
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';

import {
  Component,
  ChangeDetectorRef,
  signal
} from '@angular/core';

import {
  HttpClient,
  HttpHeaders
} from '@angular/common/http';

import { environment } from '../../../environments/environment';

import { SearchResults } from '../search-results/search-results';
import { Category } from '../categories/categories';
import { Subcategories } from '../subcategories/subcategories';
import { Filters } from '../filters/filters';

import { PageCacheService } from '../../services/page-cache.service';

interface CategoryItem {
  _id?: string;
  categoryid: string;
  categoryname: string;
  category_type?: string | null;
  isactive?: boolean | null;
  sortorder?: number | null;
}

interface ServiceListCache {
  services: any[];
  filteredServices: any[];
  selectedCategory: any;
  showSubcategories: boolean;
  selectedLocation: string;
  selectedRadiusKm: number;
  scrollPosition: number;
  selectedPostId: string;
}

@Component({
  selector: 'app-service-list',
  standalone: true,

  imports: [
    CommonModule,
    RouterModule,
    Filters,
    Category,
    Subcategories,
    SearchResults
  ],

  templateUrl: './service-list.html',
  styleUrl: './service-list.css'
})

export class ServiceList {

  showSubcategories = false;

  selectedCategory: any = null;

  isFilterOpen = false;

  services: any[] = [];

  isLoading = false;

  selectedLocation = '';

  selectedRadiusKm = 10;

  filteredServices: any[] = [];

  isLoadingServices = false;

  private readonly apiUrl = environment.apiUrl;

  // ========================================
  // PAGE CACHE
  // ========================================

  private readonly cacheKey = 'service-list';

private saveListCache(postId: string): void {

  if (typeof window === 'undefined') {
    return;
  }

  if (this.isLoadingServices) {
    return;
  }

  const cache: ServiceListCache = {

    services: [...this.services],

    filteredServices: [...this.filteredServices],

    selectedCategory: this.selectedCategory,

    showSubcategories: this.showSubcategories,

    selectedLocation: this.selectedLocation,

    selectedRadiusKm: this.selectedRadiusKm,

    scrollPosition: window.scrollY,

    selectedPostId: postId

  };

  this.pageCache.set(this.cacheKey, cache);

  console.log('Saved card ID:', postId);

}
private restoreListCache(): boolean {

  const cached =
    this.pageCache.take<ServiceListCache>(
      this.cacheKey
    );

  if (!cached) {
    return false;
  }

  this.services = [...cached.services];

  this.filteredServices = [
    ...cached.filteredServices
  ];

  this.selectedCategory =
    cached.selectedCategory;

  this.showSubcategories =
    cached.showSubcategories;

  this.selectedLocation =
    cached.selectedLocation;

  this.selectedRadiusKm =
    cached.selectedRadiusKm;

  this.isLoadingServices = false;

  this.isLoading = false;

  this.cdr.detectChanges();

  if (typeof window !== 'undefined') {

    requestAnimationFrame(() => {

      const card = document.getElementById(
        'service-card-' + cached.selectedPostId
      );

      if (card) {

        card.scrollIntoView({
          behavior: 'instant',
          block: 'center'
        });

        console.log(
          'Restored card:',
          cached.selectedPostId
        );

      } else {

        window.scrollTo(
          0,
          cached.scrollPosition
        );

      }

    });

  }

  return true;

}

  // ========================================
  // SERVICE FAVOURITES
  // ========================================

  favouriteIds = signal<Set<string>>(
    new Set<string>()
  );

  pendingFavouriteIds = signal<Set<string>>(
    new Set<string>()
  );

  private getPostId(service: any): string {

    return String(
      service?._id ||
      service?.postid ||
      service?.id ||
      ''
    );

  }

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

  isFavourite(service: any): boolean {

    return this.favouriteIds().has(
      this.getPostId(service)
    );

  }

  isFavouritePending(service: any): boolean {

    return this.pendingFavouriteIds().has(
      this.getPostId(service)
    );

  }

  loadFavourites(): void {

    if (typeof window === 'undefined') {
      return;
    }

    const token = localStorage.getItem('token');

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

        const items = Array.isArray(res?.data)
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
          'Error loading service favourites:',
          error
        );

      }

    });

  }

  toggleFavourite(
    service: any,
    event: MouseEvent
  ): void {

    event.preventDefault();

    event.stopPropagation();

    if (typeof window === 'undefined') {
      return;
    }

    const postId = this.getPostId(service);

    if (!postId) {

      console.error(
        'Service post ID missing'
      );

      return;

    }

    const token = localStorage.getItem('token');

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

      const next = new Set(ids);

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

        this.finishFavouriteRequest(postId);

      },

      error: (error) => {

        console.error(
          'Service favourite request failed:',
          error
        );

        this.finishFavouriteRequest(postId);

      }

    });

  }

  private finishFavouriteRequest(
    postId: string
  ): void {

    this.pendingFavouriteIds.update(ids => {

      const next = new Set(ids);

      next.delete(postId);

      return next;

    });

  }

  // ========================================
  // CATEGORY SELECTION
  // ========================================

  onCategorySelected(category: any): void {

    console.log(
      'Selected Service Category:',
      category
    );

    this.selectedCategory = category;

    this.showSubcategories = true;

    const selectedCategoryId =
      String(
        category?._id ||
        category?.categoryid ||
        category?.id ||
        ''
      );

    if (!selectedCategoryId) {

      this.filteredServices = [
        ...this.services
      ];

      return;

    }

    this.filteredServices =
      this.services.filter((service: any) => {

        const serviceCategoryId =
          String(
            service?.categoryId?._id ||
            service?.categoryId ||
            ''
          );

        return (
          serviceCategoryId ===
          selectedCategoryId
        );

      });

  }

  // ========================================
  // FILTER MANAGEMENT
  // ========================================

  toggleFilter(): void {

    this.isFilterOpen =
      !this.isFilterOpen;

  }

  closeFilter(): void {

    this.isFilterOpen = false;

  }

  onFiltersApplied(filters: any): void {

    const searchText =
      String(filters?.searchText || '')
        .trim()
        .toLowerCase();

    const selectedCategoryId =
      String(
        filters?.selectedCategoryId || ''
      );

    const minPrice =
      Number(filters?.minPrice || 0);

    const maxPrice =
      Number(filters?.maxPrice || 0);

    const locationText =
      String(filters?.locationText || '')
        .trim()
        .toLowerCase();

    this.filteredServices =
      this.services.filter((service: any) => {

        const title =
          String(
            service?.title ||
            service?.displayTitle ||
            ''
          ).toLowerCase();

        const description =
          String(
            service?.description ||
            service?.serviceDescription ||
            ''
          ).toLowerCase();

        const categoryId =
          String(
            service?.categoryId?._id ||
            service?.categoryId ||
            ''
          );

        const subcategoryId =
          String(
            service?.subcategoryId?._id ||
            service?.subcategoryId ||
            ''
          );

        const price =
          Number(
            service?.price ||
            service?.displayPrice ||
            0
          );

        const location =
          [
            service?.location?.address,
            service?.location?.area,
            service?.location?.city,
            service?.location?.district,
            service?.location?.state,
            service?.displayLocation
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();

        const matchesSearch =
          !searchText ||
          title.includes(searchText) ||
          description.includes(searchText);

        const matchesCategory =
          !selectedCategoryId ||
          categoryId === selectedCategoryId ||
          subcategoryId === selectedCategoryId;

        const matchesMinPrice =
          !minPrice ||
          price >= minPrice;

        const matchesMaxPrice =
          !maxPrice ||
          price <= maxPrice;

        const matchesLocation =
          !locationText ||
          location.includes(locationText);

        return (
          matchesSearch &&
          matchesCategory &&
          matchesMinPrice &&
          matchesMaxPrice &&
          matchesLocation
        );

      });

    this.isFilterOpen = false;

  }

  onFiltersReset(): void {

    this.filteredServices = [
      ...this.services
    ];

    this.isFilterOpen = false;

  }

  // ========================================
  // CONSTRUCTOR
  // ========================================

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private pageCache: PageCacheService
  ) {}

  // ========================================
  // INITIAL PAGE LOADING
  // ========================================

  ngOnInit(): void {

    // Always refresh customer favourites.
    this.loadFavourites();

    // Restore existing service cards.
    const restored =
      this.restoreListCache();

    // Call API only if cache is unavailable.
    if (!restored) {

      this.loadServices();

    }

  }

  // ========================================
  // VIEW SERVICE DETAILS
  // ========================================

viewService(service: any): void {

  const id =
    service?._id ||
    service?.postid ||
    service?.id;

  if (!id) {

    console.error(
      'Service ID missing:',
      service
    );

    return;

  }

  // Save the clicked card ID.
  this.saveListCache(String(id));

  this.router.navigate([
    '/details',
    id
  ]).then(success => {

    if (!success) {
      this.pageCache.take(this.cacheKey);
    }

  }).catch(error => {

    this.pageCache.take(this.cacheKey);

    console.error(
      'Service navigation failed:',
      error
    );

  });

}

  // ========================================
  // LOAD SERVICES FROM MONGODB
  // ========================================

  async loadServices(): Promise<void> {

    if (this.isLoadingServices) {
      return;
    }

    this.isLoadingServices = true;

    try {

      const response: any = await this.http
        .get<any>(
          `${this.apiUrl}/posts?listingType=service`
        )
        .toPromise();

      const services =
        this.extractServiceArray(response);

      this.services = services.map(
        (service: any) => ({

          ...service,

          postid:
            service?._id ||
            service?.postid ||
            '',

          mainImage:
            this.getServiceImage(service),

          displayTitle:
            service?.title ||
            'Untitled Service',

          displayCategory:
            service?.subcategoryId?.subcategoryName ||
            service?.categoryId?.categoryName ||
            service?.category ||
            'Service',

          displayPrice:
            Number(service?.price || 0),

          displayLocation:
            [
              service?.location?.city,
              service?.location?.state
            ]
              .filter(Boolean)
              .join(', ') ||
            service?.location?.address ||
            'Location',

          displayType: 'service'

        })
      );

      this.filteredServices = [
        ...this.services
      ];

      console.log(
        'Mongo service data:',
        this.services
      );

    } catch (error) {

      console.error(
        'Error loading Mongo services:',
        error
      );

      this.services = [];

      this.filteredServices = [];

    } finally {

      this.isLoadingServices = false;

      this.cdr.detectChanges();

    }

  }

  // ========================================
  // SERVICE IMAGE
  // ========================================

  getServiceImage(service: any): string {

    if (
      Array.isArray(service?.images) &&
      service.images.length > 0
    ) {

      return this.getMediaUrl(
        service.images[0]
      );

    }

    if (service?.image_url) {

      return this.getMediaUrl(
        service.image_url
      );

    }

    return 'assets/images/no-image.png';

  }

  private getMediaUrl(url: string): string {

    if (!url) {

      return 'assets/images/no-image.png';

    }

    if (
      url.startsWith('http://') ||
      url.startsWith('https://')
    ) {

      return url;

    }

    const backendUrl =
      this.apiUrl.replace('/api', '');

    return `${backendUrl}${
      url.startsWith('/')
        ? url
        : '/' + url
    }`;

  }

  // ========================================
  // SERVICE TITLE
  // ========================================

  getServiceTitle(service: any): string {

    return (
      service?.displayTitle ||
      service?.title ||
      'Untitled Service'
    );

  }

  // ========================================
  // SERVICE CATEGORY
  // ========================================

  getServiceCategory(service: any): string {

    return (
      service?.displayCategory ||
      service?.category ||
      'Service'
    );

  }

  // ========================================
  // SERVICE LOCATION
  // ========================================

  getServiceLocation(service: any): string {

    const city =
      service?.location?.city || '';

    const state =
      service?.location?.state || '';

    const address =
      service?.location?.address || '';

    return (
      [city, state]
        .filter(Boolean)
        .join(', ') ||
      address ||
      service?.displayLocation ||
      'Location'
    );

  }

  // ========================================
  // SERVICE PRICE
  // ========================================

  getServicePrice(service: any): number {

    return Number(
      service?.displayPrice ??
      service?.price ??
      0
    );

  }

  // ========================================
  // OPEN SERVICE DETAILS
  // ========================================

  openServiceDetails(service: any): void {

    this.viewService(service);

  }

  // ========================================
  // IMAGE ERROR HANDLING
  // ========================================

  onServiceImageError(event: Event): void {

    const image =
      event.target as HTMLImageElement;

    image.src =
      'assets/images/no-image.png';

  }

  // ========================================
  // TRACK BY SERVICE
  // ========================================

  trackByService(
    index: number,
    service: any
  ): string {

    return String(
      service?._id ||
      service?.postid ||
      service?.id ||
      index
    );

  }

  // ========================================
  // EXTRACT SERVICE API RESPONSE
  // ========================================

  private extractServiceArray(
    response: any
  ): any[] {

    if (Array.isArray(response)) {

      return response;

    }

    if (Array.isArray(response?.posts)) {

      return response.posts;

    }

    if (Array.isArray(response?.services)) {

      return response.services;

    }

    if (Array.isArray(response?.data)) {

      return response.data;

    }

    if (
      Array.isArray(response?.data?.posts)
    ) {

      return response.data.posts;

    }

    if (
      Array.isArray(response?.data?.services)
    ) {

      return response.data.services;

    }

    return [];

  }

  // ========================================
  // SUBCATEGORY SELECTION
  // ========================================

  onSubcategorySelected(
    subcategory: any
  ): void {

    console.log(
      'Selected Service Subcategory:',
      subcategory
    );

    const selectedSubcategoryId =
      String(
        subcategory?._id ||
        subcategory?.subcategoryid ||
        subcategory?.id ||
        ''
      );

    if (!selectedSubcategoryId) {

      return;

    }

    this.filteredServices =
      this.services.filter((service: any) => {

        const serviceSubcategoryId =
          String(
            service?.subcategoryId?._id ||
            service?.subcategoryId ||
            ''
          );

        return (
          serviceSubcategoryId ===
          selectedSubcategoryId
        );

      });

  }

  // ========================================
  // SUBCATEGORY BACK
  // ========================================

  onSubcategoryBack(): void {

    this.showSubcategories = false;

    this.selectedCategory = null;

    this.filteredServices = [
      ...this.services
    ];

  }

}
