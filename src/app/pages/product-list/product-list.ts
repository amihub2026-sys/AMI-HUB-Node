
import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  HostListener,
  ChangeDetectorRef,
  signal
} from '@angular/core';

import { CommonModule, Location } from '@angular/common';

import {
  RouterModule,
  ActivatedRoute,
  Router
} from '@angular/router';

import { FormsModule } from '@angular/forms';

import {
  HttpClient,
  HttpHeaders,
  HttpParams
} from '@angular/common/http';

import { Subscription } from 'rxjs';

import { environment } from '../../../environments/environment';

import { Category } from '../categories/categories';
import { Subcategories } from '../subcategories/subcategories';
import { SearchResults } from '../search-results/search-results';

import {
  Filters,
  FilterState
} from '../filters/filters';

import { PageCacheService } from '../../services/page-cache.service';


// ==========================================
// PRODUCT INTERFACE
// ==========================================

interface ProductCardItem {

  _id: string;
  postid?: string;

  title?: string | null;
  description?: string | null;
  price?: number | string | null;

  images?: string[];
  videos?: string[];

  categoryId?: any;
  subcategoryId?: any;
  sellerId?: any;

  listingType?: string | null;
  status?: string | null;
  isActive?: boolean;

  location?: any;
  contact?: any;

  createdAt?: string | null;
  updatedAt?: string | null;

  mainImage: string;
  displayTitle: string;
  displayPrice: number;
  displayCategory: string;
  displayLocation: string;
  displayType: string;

  categoryid?: string | null;
  subcategoryid?: string | null;
  categoryname?: string | null;
  subcategoryname?: string | null;

  district?: string | null;
  userid?: string | null;

  latitude?: number | null;
  longitude?: number | null;
  distanceKm?: number | null;

}


// ==========================================
// CATEGORY INTERFACE
// ==========================================

interface CategoryItem {

  _id: string;
  categoryid: string;
  categoryname: string;

  categoryName?: string;

  category_type?: string | null;
  categoryType?: string | null;

  isactive?: boolean | null;
  isActive?: boolean | null;

  sortorder?: number | null;
  sortOrder?: number | null;

}


// ==========================================
// SUBCATEGORY INTERFACE
// ==========================================

interface SubcategoryItem {

  _id: string;
  subcategoryid: string;
  categoryid: string;
  subcategoryname: string;

  subcategoryName?: string;
  categoryId?: string | any;

  iconurl?: string | null;
  icon?: string | null;

  isactive?: boolean | null;
  isActive?: boolean | null;

  sortorder?: number | null;
  sortOrder?: number | null;

}


// ==========================================
// PRODUCT PAGE CACHE INTERFACE
// ==========================================

interface ProductListCache {

  posts: ProductCardItem[];
  displayedPosts: ProductCardItem[];

  results: ProductCardItem[];
  filteredResults: ProductCardItem[];

  categoriesData: CategoryItem[];
  allSubcategories: SubcategoryItem[];
  subcategories: SubcategoryItem[];

  page: number;
  hasMore: boolean;

  selectedCategory: any;
  selectedCategoryId: string | number | null;
  selectedSubcategoryId: string | number | null;
  selectedCategoryName: string;

  showSubcategories: boolean;

  selectedLocation: any;
  selectedRadiusKm: number;

  locationText: string;
  searchText: string;

  minPrice: number | null;
  maxPrice: number | null;

  sortBy: string;

  scrollPosition: number;
  selectedPostId: string;

  queryParamsKey: string;

}


// ==========================================
// COMPONENT
// ==========================================

@Component({

  selector: 'app-product-list',

  standalone: true,

  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    Category,
    Subcategories,
    Filters,
    SearchResults
  ],

  templateUrl: './product-list.html',

  styleUrl: './product-list.css'

})

export class ProductList implements
  OnInit,
  AfterViewInit,
  OnDestroy {

  // ==========================================
  // API URLS
  // ==========================================

  private readonly postsApiUrl =
    `${environment.apiUrl}/posts`;

  private readonly categoriesApiUrl =
    `${environment.apiUrl}/categories`;

  private readonly subcategoriesApiUrl =
    `${environment.apiUrl}/subcategories`;


  // ==========================================
  // PAGE CACHE VARIABLES
  // ==========================================

  private readonly cacheKey = 'product-list';

  private restorePostId: string | null = null;

  private restoreScrollPosition = 0;

  private isRestoringScroll = false;

  private restoreTimer:
    ReturnType<typeof setTimeout> | null = null;

  private queryParamsSubscription?: Subscription;

  private destroyed = false;


  // ==========================================
  // PRODUCT VARIABLES
  // ==========================================

  showSubcategories = false;

  isFilterOpen = false;

  currentUserId = signal<string>('');

  posts = signal<any[]>([]);

  displayedPosts = signal<any[]>([]);

  isLoading = signal(false);

  hasMore = signal(true);


  // ==========================================
  // FAVOURITES
  // ==========================================

  favouriteIds = signal<Set<string>>(
    new Set<string>()
  );

  pendingFavouriteIds = signal<Set<string>>(
    new Set<string>()
  );


  // ==========================================
  // CATEGORIES
  // ==========================================

  subcategories = signal<SubcategoryItem[]>([]);

  categoriesData: CategoryItem[] = [];

  allSubcategories: SubcategoryItem[] = [];

  results: ProductCardItem[] = [];

  filteredResults: ProductCardItem[] = [];

  selectedCategory: any = null;


  // ==========================================
  // PAGINATION
  // ==========================================

  private page = 0;

  private readonly pageSize = 20;


  // ==========================================
  // LOCATION AND FILTERS
  // ==========================================

  selectedLocation: any = null;

  selectedRadiusKm = 10;

  locationText = '';

  searchText = '';

  minPrice: number | null = null;

  maxPrice: number | null = null;

  sortBy = 'Newest';

  selectedCategoryId: string | number | null = null;

  selectedSubcategoryId: string | number | null = null;

  selectedCategoryName = '';


  // ==========================================
  // CONSTRUCTOR
  // ==========================================

  constructor(

    private route: ActivatedRoute,

    private location: Location,

    private router: Router,

    private cdr: ChangeDetectorRef,

    private http: HttpClient,

    private pageCache: PageCacheService

  ) {}


  // ==========================================
  // AUTH HEADERS
  // ==========================================

  private getAuthHeaders(): HttpHeaders {

    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('token')
        : null;

    return new HttpHeaders({

      Authorization: token
        ? `Bearer ${token}`
        : ''

    });

  }


  // ==========================================
  // INITIAL PAGE LOADING
  // ==========================================

  async ngOnInit(): Promise<void> {

    this.loadCurrentUser();

    this.loadFavourites();

    this.loadSelectedLocationAndRadius();

    // Restore previously loaded products.

    const restored =
      this.restoreListCache();

    // Load API only when cache is unavailable.

    if (!restored) {

      await Promise.all([

        this.loadCategories(),

        this.loadAllSubcategories(),

        this.loadResults()

      ]);

    }

    if (this.destroyed) {
      return;
    }

    let skipInitialParams = restored;

    this.queryParamsSubscription =
      this.route.queryParams.subscribe(
        async (params) => {

          // Do not reset cached filters on Back.

          if (skipInitialParams) {

            skipInitialParams = false;

            return;

          }

          const categoryId =
            params['category']
              ? String(params['category'])
              : null;

          const subcategoryId =
            params['subcategory']
              ? String(params['subcategory'])
              : null;

          const queryText =
            String(params['q'] || '').trim();

          this.selectedCategoryId =
            categoryId;

          this.selectedSubcategoryId =
            subcategoryId;

          this.searchText =
            queryText;

          if (categoryId) {

            const category =
              this.categoriesData.find(
                item =>
                  String(item.categoryid) ===
                  String(categoryId)
              );

            if (category) {

              this.selectedCategory =
                category;

              this.selectedCategoryName =
                category.categoryname || '';

              this.showSubcategories = true;

              await this.loadSubcategories(
                categoryId
              );

            }

          } else {

            this.showSubcategories = false;

            this.selectedCategory = null;

            this.selectedCategoryName = '';

            this.subcategories.set([]);

          }

          if (queryText) {

            await this.syncSearchWithCategoryAndSubcategory();

          }

          if (!this.destroyed) {
            this.applyFilters();
          }

        }
      );

  }


  // ==========================================
  // SAVE PRODUCT PAGE CACHE
  // ==========================================

  private saveListCache(postId: string): void {

    if (typeof window === 'undefined') {
      return;
    }

    const cache: ProductListCache = {

      posts: [...this.posts()],

      displayedPosts: [
        ...this.displayedPosts()
      ],

      results: [...this.results],

      filteredResults: [
        ...this.filteredResults
      ],

      categoriesData: [
        ...this.categoriesData
      ],

      allSubcategories: [
        ...this.allSubcategories
      ],

      subcategories: [
        ...this.subcategories()
      ],

      page: this.page,

      hasMore: this.hasMore(),

      selectedCategory:
        this.selectedCategory,

      selectedCategoryId:
        this.selectedCategoryId,

      selectedSubcategoryId:
        this.selectedSubcategoryId,

      selectedCategoryName:
        this.selectedCategoryName,

      showSubcategories:
        this.showSubcategories,

      selectedLocation:
        this.selectedLocation,

      selectedRadiusKm:
        this.selectedRadiusKm,

      locationText: this.locationText,

      searchText: this.searchText,

      minPrice: this.minPrice,

      maxPrice: this.maxPrice,

      sortBy: this.sortBy,

      scrollPosition: window.scrollY,

      selectedPostId: postId,

      queryParamsKey: JSON.stringify(
        this.route.snapshot.queryParams
      )

    };

    this.pageCache.set(
      this.cacheKey,
      cache
    );

    console.log(
      'Product cache saved:',
      postId,
      'Page:',
      this.page,
      'Scroll:',
      cache.scrollPosition
    );

  }


  // ==========================================
  // RESTORE PRODUCT PAGE CACHE
  // ==========================================

  private restoreListCache(): boolean {

    const cached =
      this.pageCache.take<ProductListCache>(
        this.cacheKey
      );

    if (!cached) {
      return false;
    }

    const currentQueryParamsKey =
      JSON.stringify(
        this.route.snapshot.queryParams
      );

    if (
      cached.queryParamsKey !==
      currentQueryParamsKey
    ) {
      return false;
    }

    this.posts.set([
      ...cached.posts
    ]);

    this.displayedPosts.set([
      ...cached.displayedPosts
    ]);

    this.results = [
      ...cached.results
    ];

    this.filteredResults = [
      ...cached.filteredResults
    ];

    this.categoriesData = [
      ...cached.categoriesData
    ];

    this.allSubcategories = [
      ...cached.allSubcategories
    ];

    this.subcategories.set([
      ...cached.subcategories
    ]);

    this.page = cached.page;

    this.hasMore.set(
      cached.hasMore
    );

    this.selectedCategory =
      cached.selectedCategory;

    this.selectedCategoryId =
      cached.selectedCategoryId;

    this.selectedSubcategoryId =
      cached.selectedSubcategoryId;

    this.selectedCategoryName =
      cached.selectedCategoryName;

    this.showSubcategories =
      cached.showSubcategories;

    this.selectedLocation =
      cached.selectedLocation;

    this.selectedRadiusKm =
      cached.selectedRadiusKm;

    this.locationText =
      cached.locationText;

    this.searchText =
      cached.searchText;

    this.minPrice =
      cached.minPrice;

    this.maxPrice =
      cached.maxPrice;

    this.sortBy =
      cached.sortBy;

    this.restorePostId =
      cached.selectedPostId;

    this.restoreScrollPosition =
      cached.scrollPosition || 0;

    this.isRestoringScroll = true;

    this.isLoading.set(false);

    console.log(
      'Product list restored from cache',
      'Products:',
      this.posts().length,
      'Page:',
      this.page
    );

    return true;

  }


  // ==========================================
  // AFTER VIEW INITIALIZATION
  // ==========================================

  ngAfterViewInit(): void {

    if (typeof window === 'undefined') {
      return;
    }

    if (!this.restorePostId) {

      this.isRestoringScroll = false;

      return;

    }

    this.restorePreviousCard();

  }


  // ==========================================
  // RESTORE PREVIOUS PRODUCT CARD
  // ==========================================

  private restorePreviousCard(): void {

    let attempts = 0;

    const restore = () => {

      if (this.destroyed) {
        return;
      }

      const card =
        document.getElementById(
          'product-card-' +
          this.restorePostId
        );

      if (card) {

        card.scrollIntoView({

          behavior: 'instant',

          block: 'center',

          inline: 'nearest'

        });

        console.log(
          'Previous product card restored:',
          this.restorePostId
        );

        this.restoreTimer =
          setTimeout(() => {

            this.isRestoringScroll = false;

          }, 100);

        return;

      }

      attempts++;

      if (attempts < 20) {

        this.restoreTimer =
          setTimeout(restore, 100);

      } else {

        window.scrollTo({

          top: this.restoreScrollPosition,

          behavior: 'instant'

        });

        this.isRestoringScroll = false;

      }

    };

    this.restoreTimer =
      setTimeout(restore, 350);

  }


  // ==========================================
  // COMPONENT DESTROY
  // ==========================================

  ngOnDestroy(): void {

    this.destroyed = true;

    this.queryParamsSubscription?.unsubscribe();

    if (this.restoreTimer !== null) {

      clearTimeout(this.restoreTimer);

    }

  }


  // ==========================================
  // LOAD CURRENT USER
  // ==========================================

  private loadCurrentUser(): void {

    if (typeof window === 'undefined') {
      return;
    }

    const userData =
      localStorage.getItem('user');

    if (!userData) {

      this.currentUserId.set('');

      return;

    }

    try {

      const user =
        JSON.parse(userData);

      this.currentUserId.set(

        String(
          user?._id ||
          user?.id ||
          ''
        )

      );

    } catch (error) {

      console.error(
        'Invalid user data in localStorage:',
        error
      );

      this.currentUserId.set('');

    }

  }


  // ==========================================
  // CATEGORY SELECTION
  // ==========================================

  async onCategorySelected(
    category: any
  ): Promise<void> {

    console.log(
      'Selected Product Category:',
      category
    );

    if (!category) {
      return;
    }

    const categoryId =
      String(
        category?._id ||
        category?.categoryid ||
        category?.id ||
        ''
      );

    if (!categoryId) {

      console.error(
        'Product category ID missing:',
        category
      );

      return;

    }

    this.selectedCategory =
      category;

    this.selectedCategoryId =
      categoryId;

    this.selectedSubcategoryId = null;

    await this.loadSubcategories(
      categoryId
    );

    console.log(
      'Loaded product subcategories:',
      this.subcategories()
    );

    this.showSubcategories = true;

    this.applyFilters();

    this.cdr.detectChanges();

  }


  // ==========================================
  // FAVOURITES FUNCTIONALITY
  // ==========================================

  private getPostId(item: any): string {

    return String(

      item?._id ||
      item?.postid ||
      ''

    );

  }

  isFavourite(item: any): boolean {

    return this.favouriteIds().has(
      this.getPostId(item)
    );

  }

  isFavouritePending(item: any): boolean {

    return this.pendingFavouriteIds().has(
      this.getPostId(item)
    );

  }

  loadFavourites(): void {

    if (typeof window === 'undefined') {
      return;
    }

    const token =
      localStorage.getItem('token');

    if (!token) {

      this.favouriteIds.set(
        new Set<string>()
      );

      return;

    }

    this.http.get<any>(

      `${environment.apiUrl}/favorites`,

      {
        headers: this.getAuthHeaders()
      }

    ).subscribe({

      next: (res) => {

        const items =
          Array.isArray(res?.data)
            ? res.data
            : [];

        const ids = items

          .map((fav: any) =>

            typeof fav?.postId === 'object'
              ? fav.postId?._id
              : fav?.postId

          )

          .filter(Boolean)

          .map(String);

        this.favouriteIds.set(
          new Set<string>(ids)
        );

      },

      error: (error) => {

        console.error(
          'Load favourites failed:',
          error
        );

      }

    });

  }

  toggleFavourite(
    item: any,
    event: MouseEvent
  ): void {

    event.preventDefault();

    event.stopPropagation();

    if (typeof window === 'undefined') {
      return;
    }

    const postId =
      this.getPostId(item);

    if (!postId) {
      return;
    }

    const token =
      localStorage.getItem('token');

    if (!token) {

      this.router.navigate(
        ['/login'],
        {
          queryParams: {
            returnUrl: this.router.url
          }
        }
      );

      return;

    }

    if (
      this.pendingFavouriteIds().has(postId)
    ) {
      return;
    }

    this.pendingFavouriteIds.update(ids => {

      const next =
        new Set(ids);

      next.add(postId);

      return next;

    });

    this.http.post<any>(

      `${environment.apiUrl}/favorites/${postId}`,

      {},

      {
        headers: this.getAuthHeaders()
      }

    ).subscribe({

      next: () => {

        this.loadFavourites();

        this.finishFavouriteRequest(
          postId
        );

      },

      error: (error) => {

        console.error(
          'Favourite request failed:',
          error
        );

        this.finishFavouriteRequest(
          postId
        );

        if (error.status === 401) {

          this.router.navigate(
            ['/login'],
            {
              queryParams: {
                returnUrl: this.router.url
              }
            }
          );

        }

      }

    });

  }

  private finishFavouriteRequest(
    postId: string
  ): void {

    this.pendingFavouriteIds.update(ids => {

      const next =
        new Set(ids);

      next.delete(postId);

      return next;

    });

  }


  // ==========================================
  // LOAD PRODUCT RESULTS
  // ==========================================

  async loadResults(): Promise<void> {

    this.isLoading.set(true);

    this.cdr.detectChanges();

    try {

      const params =
        new HttpParams()

          .set('listingType', 'product')

          .set('page', '1')

          .set('limit', '20');

      const response: any =
        await this.http.get<any>(

          this.postsApiUrl,

          {
            params,
            headers: this.getAuthHeaders()
          }

        ).toPromise();

      if (this.destroyed) {
        return;
      }

      const rawPosts =

        response?.data?.posts ||

        response?.posts ||

        response?.data ||

        [];

      const posts =
        Array.isArray(rawPosts)
          ? rawPosts
          : [];

      const mapped: ProductCardItem[] =
        posts.map((item: any) =>

          this.mapMongoPost(item)

        );

      this.results = mapped;

      this.filteredResults = [
        ...mapped
      ];

      this.posts.set(mapped);

      this.displayedPosts.set(mapped);

      this.page = 1;

      this.hasMore.set(
        mapped.length >= this.pageSize
      );

    } catch (error) {

      console.error(
        'Error loading Mongo product cards:',
        error
      );

      this.results = [];

      this.filteredResults = [];

      this.posts.set([]);

      this.displayedPosts.set([]);

      this.hasMore.set(false);

    } finally {

      this.isLoading.set(false);

      if (!this.destroyed) {

        this.cdr.detectChanges();

      }

    }

  }


  // ==========================================
  // MAP MONGODB POST
  // ==========================================

  private mapMongoPost(
    item: any
  ): ProductCardItem {

    const category =
      typeof item?.categoryId === 'object'
        ? item.categoryId
        : null;

    const subcategory =
      typeof item?.subcategoryId === 'object'
        ? item.subcategoryId
        : null;

    const seller =
      typeof item?.sellerId === 'object'
        ? item.sellerId
        : null;

    const categoryId =

      category?._id ||

      item?.categoryId ||

      '';

    const subcategoryId =

      subcategory?._id ||

      item?.subcategoryId ||

      '';

    const categoryName =

      category?.categoryName ||

      item?.categoryName ||

      item?.category ||

      'Category';

    const subcategoryName =

      subcategory?.subcategoryName ||

      item?.subcategoryName ||

      item?.subcategory ||

      '';

    const city =
      item?.location?.city || '';

    const state =
      item?.location?.state || '';

    const address =
      item?.location?.address || '';

    const displayLocation =

      [city, state]
        .filter(Boolean)
        .join(', ') ||

      address ||

      'Location not available';

    return {

      ...item,

      _id: String(item?._id || ''),

      postid: String(item?._id || ''),

      userid: String(

        seller?._id ||

        item?.sellerId ||

        ''

      ),

      categoryid:
        String(categoryId),

      subcategoryid:
        String(subcategoryId),

      categoryname:
        categoryName,

      subcategoryname:
        subcategoryName,

      mainImage:
        this.getMainImage(item),

      displayTitle:
        item?.title || 'Untitled',

      displayPrice:
        Number(item?.price || 0),

      displayCategory:
        subcategoryName || categoryName,

      displayLocation,

      displayType:
        String(
          item?.listingType || 'product'
        ).toLowerCase(),

      district:
        city || state || address || null,

      latitude:
        this.toNumberOrNull(
          item?.location?.latitude
        ),

      longitude:
        this.toNumberOrNull(
          item?.location?.longitude
        )

    };

  }


  // ==========================================
  // CONVERT NUMBER
  // ==========================================

  private toNumberOrNull(
    value: any
  ): number | null {

    const numberValue =
      Number(value);

    return Number.isFinite(numberValue)
      ? numberValue
      : null;

  }


  // ==========================================
  // BUILD LOCATION
  // ==========================================

  buildLocation(item: any): string {

    if (item?.location) {

      if (
        typeof item.location === 'string'
      ) {

        return item.location;

      }

      return [

        item?.location?.area,

        item?.location?.city,

        item?.location?.district,

        item?.location?.state

      ]

        .filter(Boolean)

        .join(', ') ||

        'Location not available';

    }

    return (

      item?.displayLocation ||

      item?.address ||

      item?.city ||

      'Location not available'

    );

  }


  // ==========================================
  // GET DISTRICT
  // ==========================================

  getDistrict(item: any): string {

    return (

      item?.location?.district ||

      item?.location?.city ||

      item?.location?.state ||

      item?.district ||

      item?.displayLocation ||

      'Location'

    );

  }


  // ==========================================
  // OPEN PRODUCT DETAILS
  // ==========================================

  openDetails(item: ProductCardItem): void {

    const id =
      item?._id || item?.postid;

    if (!id) {

      console.error(
        'Mongo post id missing:',
        item
      );

      return;

    }

    // SAVE CURRENT PRODUCT PAGE

    this.saveListCache(
      String(id)
    );

    this.router.navigate([

      '/details',

      id

    ]).then(success => {

      if (!success) {

        this.pageCache.take(
          this.cacheKey
        );

      }

    }).catch(error => {

      this.pageCache.take(
        this.cacheKey
      );

      console.error(
        'Product navigation failed:',
        error
      );

    });

  }


  // ==========================================
  // LOAD LOCATION AND RADIUS
  // ==========================================

  private loadSelectedLocationAndRadius(): void {

    if (typeof window === 'undefined') {
      return;
    }

    const savedRadius =
      localStorage.getItem(
        'selectedRadiusKm'
      );

    if (
      savedRadius &&
      !isNaN(Number(savedRadius))
    ) {

      this.selectedRadiusKm =
        Number(savedRadius);

    } else {

      this.selectedRadiusKm = 10;

    }

    const savedLocation =
      localStorage.getItem(
        'amh_selected_location'
      );

    if (savedLocation) {

      try {

        const parsed =
          JSON.parse(savedLocation);

        this.selectedLocation = {

          ...parsed,

          lat:
            parsed?.lat != null
              ? Number(parsed.lat)
              : null,

          lon:
            parsed?.lon != null
              ? Number(parsed.lon)
              : null

        };

        this.locationText = '';

      } catch (error) {

        console.error(
          'Failed to parse selected location:',
          error
        );

        this.selectedLocation = null;

      }

    }

  }


  // ==========================================
  // LOAD CATEGORIES
  // ==========================================

  async loadCategories(): Promise<void> {

    try {

      const response: any =
        await this.http.get<any>(
          this.categoriesApiUrl
        ).toPromise();

      const rawCategories =

        response?.data?.categories ||

        response?.categories ||

        response?.data ||

        [];

      const categories =
        Array.isArray(rawCategories)
          ? rawCategories
          : [];

      this.categoriesData = categories

        .map((item: any) => ({

          ...item,

          _id:
            String(item?._id || ''),

          categoryid:
            String(item?._id || ''),

          categoryname:

            item?.categoryName ||

            item?.categoryname ||

            '',

          category_type:

            item?.categoryType ||

            item?.category_type ||

            null,

          isactive:

            item?.isActive ??

            item?.isactive ??

            true,

          sortorder: Number(

            item?.sortOrder ??

            item?.sortorder ??

            0

          )

        }))

        .filter((category: CategoryItem) => {

          const type = String(
            category.category_type || ''
          )
            .trim()
            .toLowerCase();

          return (

            category.isactive !== false &&

            type === 'product'

          );

        })

        .sort(
          (a: CategoryItem, b: CategoryItem) =>

            Number(a.sortorder || 0) -

            Number(b.sortorder || 0)

        );

      console.log(
        'Common product categories:',
        this.categoriesData
      );

    } catch (error) {

      console.error(
        'Error loading Mongo product categories:',
        error
      );

      this.categoriesData = [];

    }

  }


  // ==========================================
  // APPLY FILTERS FROM FILTER COMPONENT
  // ==========================================

  onFiltersApplied(
    filters: FilterState
  ): void {

    this.searchText =
      String(
        filters?.searchText || ''
      ).trim();

    this.locationText =
      String(
        filters?.locationText || ''
      ).trim();

    this.minPrice =

      filters?.minPrice !== null &&

      filters?.minPrice !== undefined

        ? Number(filters.minPrice)

        : null;

    this.maxPrice =

      filters?.maxPrice !== null &&

      filters?.maxPrice !== undefined

        ? Number(filters.maxPrice)

        : null;

    this.selectedCategoryId =
      filters?.selectedCategoryId

        ? String(
            filters.selectedCategoryId
          )

        : this.selectedCategoryId;

    this.sortBy =
      filters?.sortBy || 'Newest';

    this.applyFilters();

    this.isFilterOpen = false;

  }


  // ==========================================
  // RESET FILTER COMPONENT
  // ==========================================

  onFiltersReset(): void {

    this.searchText = '';

    this.minPrice = null;

    this.maxPrice = null;

    this.sortBy = 'Newest';

    this.selectedCategoryId = null;

    this.selectedSubcategoryId = null;

    this.showSubcategories = false;

    this.selectedCategory = null;

    this.applyFilters();

    this.isFilterOpen = false;

  }


  // ==========================================
  // LOAD ALL SUBCATEGORIES
  // ==========================================

  async loadAllSubcategories(): Promise<void> {

    try {

      const response: any =
        await this.http.get<any>(
          this.subcategoriesApiUrl
        ).toPromise();

      const rawSubcategories =

        response?.data?.subcategories ||

        response?.subcategories ||

        response?.data ||

        [];

      const subcategories =
        Array.isArray(rawSubcategories)
          ? rawSubcategories
          : [];

      this.allSubcategories =
        subcategories.map((item: any) => {

          const categoryId =
            typeof item?.categoryId === 'object'

              ? item.categoryId?._id

              : item?.categoryId;

          return {

            ...item,

            _id:
              String(item?._id || ''),

            subcategoryid:
              String(item?._id || ''),

            categoryid:
              String(categoryId || ''),

            subcategoryname:

              item?.subcategoryName ||

              item?.subcategoryname ||

              '',

            iconurl:
              this.getMediaUrl(

                item?.icon ||

                item?.iconurl ||

                ''

              ),

            isactive:

              item?.isActive ??

              item?.isactive ??

              true,

            sortorder: Number(

              item?.sortOrder ??

              item?.sortorder ??

              0

            )

          };

        });

    } catch (error) {

      console.error(
        'Error loading Mongo subcategories:',
        error
      );

      this.allSubcategories = [];

    }

  }


  // ==========================================
  // LOAD SELECTED SUBCATEGORIES
  // ==========================================

  async loadSubcategories(

    categoryId: string | number | null

  ): Promise<void> {

    if (!categoryId) {

      this.subcategories.set([]);

      return;

    }

    const filtered =
      this.allSubcategories.filter(

        (sub: any) =>

          String(sub.categoryid) ===
          String(categoryId)

      );

    this.subcategories.set(filtered);

  }


  // ==========================================
  // SEARCH TEXT CHANGE
  // ==========================================

  async onSearchTextChange(): Promise<void> {

    await this.syncSearchWithCategoryAndSubcategory();

    this.applyFilters();

  }


  // ==========================================
  // SYNC SEARCH AND CATEGORIES
  // ==========================================

  async syncSearchWithCategoryAndSubcategory():
    Promise<void> {

    const keyword =
      this.searchText
        .trim()
        .toLowerCase();

    if (!keyword) {

      this.selectedCategoryId = null;

      this.selectedSubcategoryId = null;

      this.selectedCategoryName = '';

      this.subcategories.set([]);

      return;

    }

    const matchedCategory =
      this.categoriesData.find(

        c =>

          (c.categoryname || '')
            .toString()
            .trim()
            .toLowerCase() === keyword

      );

    if (matchedCategory) {

      this.selectedCategoryId =
        String(
          matchedCategory.categoryid
        );

      this.selectedSubcategoryId = null;

      this.selectedCategoryName =
        matchedCategory.categoryname || '';

      await this.loadSubcategories(
        this.selectedCategoryId
      );

      return;

    }

    const matchedSubcategory =
      this.allSubcategories.find(

        s =>

          (s.subcategoryname || '')
            .toString()
            .trim()
            .toLowerCase() === keyword

      );

    if (matchedSubcategory) {

      this.selectedCategoryId =
        String(
          matchedSubcategory.categoryid
        );

      this.selectedSubcategoryId =
        String(
          matchedSubcategory.subcategoryid
        );

      const selectedCategory =
        this.categoriesData.find(

          c =>

            String(c.categoryid) ===

            String(
              matchedSubcategory.categoryid
            )

        );

      this.selectedCategoryName =
        selectedCategory?.categoryname || '';

      await this.loadSubcategories(
        this.selectedCategoryId
      );

      return;

    }

    const matchedPostByCategory =
      this.posts().find(post => {

        const categoryName = (

          post?.category ??

          post?.categoryname ??

          ''

        )

          .toString()

          .trim()

          .toLowerCase();

        return categoryName.includes(
          keyword
        );

      });

    if (matchedPostByCategory) {

      const matchedCategoryFromPost =
        this.categoriesData.find(c => {

          const categoryName =

            (c.categoryname || '')

              .toString()

              .trim()

              .toLowerCase();

          return categoryName === (

            matchedPostByCategory?.category ??

            matchedPostByCategory?.categoryname ??

            ''

          )

            .toString()

            .trim()

            .toLowerCase();

        });

      if (matchedCategoryFromPost) {

        this.selectedCategoryId =
          String(
            matchedCategoryFromPost.categoryid
          );

        this.selectedSubcategoryId = null;

        this.selectedCategoryName =
          matchedCategoryFromPost.categoryname || '';

        await this.loadSubcategories(
          this.selectedCategoryId
        );

      }

    }

  }


  // ==========================================
  // CATEGORY CHANGE
  // ==========================================

  async onCategoryChange(): Promise<void> {

    this.selectedCategoryId =
      this.selectedCategoryId

        ? String(this.selectedCategoryId)

        : null;

    this.selectedSubcategoryId = null;

    const selectedCategory =
      this.categoriesData.find(

        c =>

          String(c.categoryid) ===

          String(this.selectedCategoryId)

      );

    this.selectedCategoryName =
      selectedCategory?.categoryname || '';

    this.searchText =
      selectedCategory?.categoryname || '';

    await this.loadSubcategories(
      this.selectedCategoryId
    );

    this.applyFilters();

  }


  // ==========================================
  // SHOW ALL SUBCATEGORY POSTS
  // ==========================================

  showAllSubcategoryPosts(): void {

    this.selectedSubcategoryId = null;

    const selectedCategory =
      this.categoriesData.find(

        c =>

          String(c.categoryid) ===

          String(this.selectedCategoryId)

      );

    this.searchText =
      selectedCategory?.categoryname || '';

    this.applyFilters();

  }


  // ==========================================
  // LOCATION COORDINATES
  // ==========================================

  private hasValidCoordinates(
    value: any
  ): boolean {

    return (

      value &&

      value.lat != null &&

      value.lon != null &&

      !isNaN(Number(value.lat)) &&

      !isNaN(Number(value.lon))

    );

  }

  private toRad(value: number): number {

    return (
      value * Math.PI
    ) / 180;

  }


  // ==========================================
  // CALCULATE DISTANCE
  // ==========================================

  private calculateDistanceKm(

    lat1: number,

    lon1: number,

    lat2: number,

    lon2: number

  ): number {

    const earthRadiusKm = 6371;

    const dLat =
      this.toRad(lat2 - lat1);

    const dLon =
      this.toRad(lon2 - lon1);

    const a =

      Math.sin(dLat / 2) *
      Math.sin(dLat / 2) +

      Math.cos(this.toRad(lat1)) *

      Math.cos(this.toRad(lat2)) *

      Math.sin(dLon / 2) *

      Math.sin(dLon / 2);

    const c =
      2 * Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a)
      );

    return earthRadiusKm * c;

  }


  // ==========================================
  // PROCESS POSTS WITH DISTANCE
  // ==========================================

  private processPostsWithDistance(
    posts: any[]
  ): any[] {

    if (
      !this.hasValidCoordinates(
        this.selectedLocation
      )
    ) {

      return posts.map((post: any) => ({

        ...post,

        distanceKm: null

      }));

    }

    const originLat =
      Number(this.selectedLocation.lat);

    const originLon =
      Number(this.selectedLocation.lon);

    return posts.map((post: any) => {

      const postLat =

        post?.latitude != null

          ? Number(post.latitude)

          : post?.lat != null

            ? Number(post.lat)

            : null;

      const postLon =

        post?.longitude != null

          ? Number(post.longitude)

          : post?.lon != null

            ? Number(post.lon)

            : null;

      const hasPostCoords =

        postLat != null &&

        postLon != null &&

        !isNaN(postLat) &&

        !isNaN(postLon);

      if (!hasPostCoords) {

        return {

          ...post,

          distanceKm: null

        };

      }

      const distanceKm =
        this.calculateDistanceKm(

          originLat,

          originLon,

          postLat,

          postLon

        );

      return {

        ...post,

        distanceKm:
          Number(distanceKm.toFixed(1))

      };

    });

  }


  // ==========================================
  // APPLY PRODUCT FILTERS
  // ==========================================

  applyFilters(): void {

    if (typeof window !== 'undefined') {

      localStorage.setItem(

        'selectedRadiusKm',

        String(this.selectedRadiusKm)

      );

    }

    let data = [
      ...this.posts()
    ];

    const search =
      this.searchText
        .trim()
        .toLowerCase();

    const locationSearch =
      this.locationText
        .trim()
        .toLowerCase();

    const selectedCategory =
      this.categoriesData.find(

        c =>

          String(c.categoryid) ===

          String(this.selectedCategoryId)

      );

    const selectedCategoryName = (

      selectedCategory?.categoryname || ''

    ).toLowerCase();

    const selectedSubcategory =
      this.subcategories().find(

        s =>

          String(s.subcategoryid) ===

          String(this.selectedSubcategoryId)

      );

    const selectedSubcategoryName = (

      selectedSubcategory?.subcategoryname || ''

    ).toLowerCase();


    // SEARCH FILTER

    if (search) {

      data = data.filter(post => {

        const haystack = [

          post?.title,

          post?.description,

          post?.category,

          post?.categoryname,

          post?.subcategory,

          post?.subcategoryname,

          post?.location?.address,

          post?.location?.area,

          post?.location?.city,

          post?.location?.district,

          post?.location?.state,

          post?.displayLocation,

          post?.address,

          post?.area,

          post?.city

        ]

          .filter(Boolean)

          .join(' ')

          .toLowerCase();

        return haystack.includes(
          search
        );

      });

    }


    // LOCATION FILTER

    if (locationSearch) {

      data = data.filter(post => {

        const locationHaystack = [

          post?.location?.address,

          post?.location?.area,

          post?.location?.city,

          post?.location?.district,

          post?.location?.state,

          post?.displayLocation,

          post?.address,

          post?.area,

          post?.city,

          post?.full_address,

          post?.place_name

        ]

          .filter(Boolean)

          .join(' ')

          .toLowerCase();

        return locationHaystack.includes(
          locationSearch
        );

      });

    }


    // RADIUS FILTER

    if (

      this.hasValidCoordinates(
        this.selectedLocation
      ) &&

      this.selectedRadiusKm > 0

    ) {

      data = data.filter(post => {

        const postLat =

          post?.latitude != null

            ? Number(post.latitude)

            : post?.lat != null

              ? Number(post.lat)

              : null;

        const postLon =

          post?.longitude != null

            ? Number(post.longitude)

            : post?.lon != null

              ? Number(post.lon)

              : null;

        const hasPostCoords =

          postLat != null &&

          postLon != null &&

          !isNaN(postLat) &&

          !isNaN(postLon);

        if (!hasPostCoords) {

          return true;

        }

        const distanceKm =
          this.calculateDistanceKm(

            Number(
              this.selectedLocation.lat
            ),

            Number(
              this.selectedLocation.lon
            ),

            postLat,

            postLon

          );

        return (
          distanceKm <= this.selectedRadiusKm
        );

      });

    }


    // CATEGORY FILTER

    if (this.selectedCategoryId !== null) {

      data = data.filter(post => {

        const postCategoryId =
          String(

            post?.categoryid ??

            post?.categoryId?._id ??

            post?.categoryId ??

            ''

          );

        const postCategoryName = (

          post?.category ??

          post?.categoryname ??

          ''

        )

          .toString()

          .trim()

          .toLowerCase();

        return (

          postCategoryId ===
          String(this.selectedCategoryId) ||

          postCategoryName ===
          selectedCategoryName

        );

      });

    }


    // SUBCATEGORY FILTER

    if (this.selectedSubcategoryId !== null) {

      data = data.filter(post => {

        const postSubcategoryId =
          String(

            post?.subcategoryid ??

            post?.subcategoryId?._id ??

            post?.subcategoryId ??

            ''

          );

        const postSubcategoryName = (

          post?.subcategory ??

          post?.subcategoryname ??

          ''

        )

          .toString()

          .trim()

          .toLowerCase();

        return (

          postSubcategoryId ===
          String(this.selectedSubcategoryId) ||

          postSubcategoryName ===
          selectedSubcategoryName

        );

      });

    }


    // MINIMUM PRICE

    if (

      this.minPrice !== null &&

      this.minPrice !== undefined &&

      this.minPrice !== 0

    ) {

      data = data.filter(

        post =>

          Number(post?.price || 0) >=

          Number(this.minPrice)

      );

    }


    // MAXIMUM PRICE

    if (

      this.maxPrice !== null &&

      this.maxPrice !== undefined &&

      this.maxPrice !== 0

    ) {

      data = data.filter(

        post =>

          Number(post?.price || 0) <=

          Number(this.maxPrice)

      );

    }


    // SORT NEWEST

    if (this.sortBy === 'Newest') {

      data.sort((a, b) => {

        const aTime =
          new Date(

            a?.createdAt ||

            a?.createdon ||

            0

          ).getTime();

        const bTime =
          new Date(

            b?.createdAt ||

            b?.createdon ||

            0

          ).getTime();

        return bTime - aTime;

      });

    }


    // SORT OLDEST

    else if (this.sortBy === 'Oldest') {

      data.sort((a, b) => {

        const aTime =
          new Date(

            a?.createdAt ||

            a?.createdon ||

            0

          ).getTime();

        const bTime =
          new Date(

            b?.createdAt ||

            b?.createdon ||

            0

          ).getTime();

        return aTime - bTime;

      });

    }


    // PRICE LOW TO HIGH

    else if (
      this.sortBy === 'Price Low to High'
    ) {

      data.sort(

        (a, b) =>

          Number(a?.price || 0) -

          Number(b?.price || 0)

      );

    }


    // PRICE HIGH TO LOW

    else if (
      this.sortBy === 'Price High to Low'
    ) {

      data.sort(

        (a, b) =>

          Number(b?.price || 0) -

          Number(a?.price || 0)

      );

    }

    this.displayedPosts.set(data);

    if (!this.destroyed) {

      this.cdr.detectChanges();

    }

  }


  // ==========================================
  // RESET ALL FILTERS
  // ==========================================

  resetFilters(): void {

    this.searchText = '';

    this.locationText =

      this.selectedLocation?.name ||

      this.selectedLocation?.address ||

      this.selectedLocation?.place_name ||

      this.selectedLocation?.city ||

      '';

    this.selectedCategoryId = null;

    this.selectedSubcategoryId = null;

    this.selectedCategoryName = '';

    this.minPrice = null;

    this.maxPrice = null;

    this.sortBy = 'Newest';

    this.selectedRadiusKm = 10;

    this.subcategories.set([]);

    if (typeof window !== 'undefined') {

      localStorage.setItem(

        'selectedRadiusKm',

        String(this.selectedRadiusKm)

      );

    }

    this.applyFilters();

  }


  // ==========================================
  // LOAD MORE PRODUCTS
  // ==========================================

  async loadMorePosts(): Promise<void> {

    if (

      this.isLoading() ||

      !this.hasMore() ||

      this.isRestoringScroll ||

      this.destroyed

    ) {

      return;

    }

    this.isLoading.set(true);

    try {

      const nextPage =
        this.page + 1;

      const params =
        new HttpParams()

          .set(
            'listingType',
            'product'
          )

          .set(
            'page',
            String(nextPage)
          )

          .set(
            'limit',
            String(this.pageSize)
          );

      const response: any =
        await this.http.get<any>(

          this.postsApiUrl,

          {

            params,

            headers:
              this.getAuthHeaders()

          }

        ).toPromise();

      if (this.destroyed) {
        return;
      }

      const rawPosts =

        response?.data?.posts ||

        response?.posts ||

        response?.data ||

        [];

      let newPosts: ProductCardItem[] =

        Array.isArray(rawPosts)

          ? rawPosts.map((post: any) =>

              this.mapMongoPost(post)

            )

          : [];

      newPosts =
        this.processPostsWithDistance(
          newPosts
        );

      if (
        newPosts.length < this.pageSize
      ) {

        this.hasMore.set(false);

      }

      const existingIds =
        new Set(

          this.posts().map((post: any) =>

            String(post?._id || '')

          )

        );

      const uniqueNewPosts =
        newPosts.filter(

          (post: any) =>

            !existingIds.has(
              String(post?._id || '')
            )

        );

      const allPosts = [

        ...this.posts(),

        ...uniqueNewPosts

      ];

      this.posts.set(allPosts);

      this.results = allPosts;

      this.filteredResults = [
        ...allPosts
      ];

      this.page = nextPage;

      this.applyFilters();

    } catch (error) {

      console.error(
        'Error loading more Mongo products:',
        error
      );

      this.hasMore.set(false);

    } finally {

      this.isLoading.set(false);

    }

  }


  // ==========================================
  // SHORT LOCATION
  // ==========================================

  getShortLocation(post: any): string {

    if (
      typeof post?.location === 'string'
    ) {

      const parts =
        post.location

          .split(',')

          .map(
            (part: string) => part.trim()
          )

          .filter(Boolean);

      return parts
        .slice(0, 2)
        .join(', ');

    }

    return [

      post?.location?.area,

      post?.location?.city,

      post?.location?.district,

      post?.location?.state

    ]

      .filter(Boolean)

      .slice(0, 2)

      .join(', ');

  }


  // ==========================================
  // INFINITE SCROLL
  // ==========================================

  @HostListener('window:scroll')

  async onScroll(): Promise<void> {

    if (typeof window === 'undefined') {
      return;
    }

    // Prevent extra loading during restoration.

    if (this.isRestoringScroll) {
      return;
    }

    const scrollPosition =

      window.innerHeight +

      window.scrollY;

    const threshold =

      document.body.offsetHeight - 300;

    if (scrollPosition >= threshold) {

      await this.loadMorePosts();

    }

  }


  // ==========================================
  // MEDIA URL
  // ==========================================

  private getMediaUrl(url: string): string {

    if (!url) {

      return 'assets/no-image.png';

    }

    if (

      url.startsWith('http://') ||

      url.startsWith('https://')

    ) {

      return url;

    }

    const backendUrl =
      environment.apiUrl.replace(
        '/api',
        ''
      );

    return `${backendUrl}${
      url.startsWith('/')
        ? url
        : `/${url}`
    }`;

  }


  // ==========================================
  // PRODUCT IMAGE
  // ==========================================

  getMainImage(post: any): string {

    const image =

      Array.isArray(post?.images) &&

      post.images.length > 0

        ? post.images[0]

        : post?.image_url ||

          post?.imageUrl ||

          '';

    return this.getMediaUrl(image);

  }


  // ==========================================
  // TRACK BY PRODUCT ID
  // ==========================================

  trackByPostId(
    index: number,
    post: any
  ): string {

    return String(

      post?._id ||

      post?.postid ||

      index

    );

  }


  // ==========================================
  // FILTER TOGGLE
  // ==========================================

  toggleFilter(): void {

    this.isFilterOpen =
      !this.isFilterOpen;

  }


  // ==========================================
  // BACK BUTTON
  // ==========================================

  goBack(): void {

    this.location.back();

  }


  // ==========================================
  // SUBCATEGORY SELECTED
  // ==========================================

  onSubcategorySelected(
    subcategory: any
  ): void {

    console.log(
      'Selected Product Subcategory:',
      subcategory
    );

    this.selectedSubcategoryId =
      String(

        subcategory?._id ||

        subcategory?.subcategoryid ||

        subcategory?.id ||

        ''

      );

    this.applyFilters();

  }


  // ==========================================
  // SUBCATEGORY BACK
  // ==========================================

  onSubcategoryBack(): void {

    this.showSubcategories = false;

    this.selectedCategory = null;

    this.selectedCategoryId = null;

    this.selectedSubcategoryId = null;

    this.applyFilters();

  }

}
