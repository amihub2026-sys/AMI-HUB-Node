
import {
  Component,
  OnInit,
  OnDestroy,
  AfterViewInit,
  signal,
  ChangeDetectorRef,
  NgZone,
  ElementRef,
  ViewChild
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ApiService } from '../../services/api.service';
import { PageCacheService } from '../../services/page-cache.service';

import { Category } from '../categories/categories';


// ============================================
// CATEGORY INTERFACE
// ============================================

interface CategoryItem {
  categoryid: number;
  categoryname: string;
  category_type?: string | null;
  isactive?: boolean | null;
  sortorder?: number | null;
}


// ============================================
// HOME PAGE CACHE
// ============================================

type HomeSection =
  'featured' |
  'services' |
  'products';

interface HomePageCache {

  heroSliders: any[];

  browseCategories: any[];
  productCategories: any[];
  serviceCategories: any[];

  featuredBusinesses: any[];
  trendingPosts: any[];
  latestProducts: any[];
  latestJobs: any[];

  currentSlide: number;
  trendingOffset: number;
  featuredCardOffset: number;

  selectedSection: HomeSection;
  scrollPosition: number;

}


@Component({

  selector: 'app-home',

  templateUrl: './home.html',

  styleUrls: ['./home.css'],

  standalone: true,

  imports: [
    CommonModule,
    FormsModule,
    Category,
    RouterModule
  ]

})

export class Home implements
  OnInit,
  AfterViewInit,
  OnDestroy {

  @ViewChild('categorySlider')
  categorySlider!: ElementRef<HTMLDivElement>;


  // ============================================
  // HOME CACHE VARIABLES
  // ============================================

  private readonly cacheKey = 'home-page';

  private restoreSection: HomeSection | null = null;

  private restoreScrollPosition = 0;

  private restoreTimer:
    ReturnType<typeof setTimeout> | null = null;

  private homeViewTimer:
    ReturnType<typeof setTimeout> | null = null;

  private homeDataReady = false;

  private destroyed = false;


  // ============================================
  // CONSTRUCTOR
  // ============================================

  constructor(

    public router: Router,

    private api: ApiService,

    private cdr: ChangeDetectorRef,

    private ngZone: NgZone,

    private pageCache: PageCacheService

  ) {}


  // ============================================
  // FEATURED CARD AUTO ROTATION
  // ============================================

  private featuredCardOffset = signal(0);

  private featuredCardsInterval:
    ReturnType<typeof setInterval> | null = null;


  // ============================================
  // HOME PAGE VARIABLES
  // ============================================

  jobs: any[] = [];

  heroSliders: any[] = [];

  currentSlide = 0;

  autoSlideInterval: any;

  customersCount = 0;

  productsCount = 0;

  servicesCount = 0;

  sellersCount = 0;

  animatedCustomersCount = 0;

  animatedProductsCount = 0;

  animatedServicesCount = 0;

  animatedSellersCount = 0;

  counterInterval: any;

  readonly targetCustomersCount = 1500;

  readonly targetProductsCount = 910;

  readonly targetServicesCount = 650;

  readonly targetSellersCount = 500;

  activeTab: string = 'all';

  searchQuery: string = '';

  recognition: any;

  currentUserId = signal<string>('');

  trendingPosts = signal<any[]>([]);

  isTrendingLoading = signal(false);

  browseCategories = signal<any[]>([]);

  productCategories = signal<any[]>([]);

  serviceCategories = signal<any[]>([]);

  isCategoriesLoading = signal(false);

  featuredBusinesses = signal<any[]>([]);

  isFeaturedLoading = signal(false);

  latestProducts = signal<any[]>([]);

  isLatestLoading = signal(false);

  latestJobs: any[] = [];

  trendingOffset = signal(0);

  private trendingInterval: any;

  readonly visibleTrendingCount = 5;


  // ============================================
  // INITIAL HOME PAGE LOADING
  // ============================================

  async ngOnInit(): Promise<void> {

    if (typeof window !== 'undefined') {

      try {

        const user = JSON.parse(
          localStorage.getItem('user') || '{}'
        );

        this.currentUserId.set(

          String(
            user?._id ||
            user?.id ||
            ''
          )

        );

      } catch (error) {

        this.currentUserId.set('');

        console.error(
          'User data loading error:',
          error
        );

      }

    }


    // RESTORE PREVIOUS HOME PAGE

    const restored = this.restoreHomeCache();

    if (restored) {

      this.startAutoSlide();

      this.startFeaturedCardsRotation();

      this.startTrendingAutoScroll();

      await this.applyFavoriteStatus();

      return;

    }


    // NORMAL HOME PAGE LOADING

    const jobsRequest = this.loadLatestJobs();

    await this.loadHeroSliders();

    if (this.destroyed) return;

    this.startAutoSlide();

    await this.loadBrowseCategories();

    if (this.destroyed) return;

    await this.loadFeaturedBusinesses();

    if (this.destroyed) return;

    await this.loadTrendingPosts();

    if (this.destroyed) return;

    await this.loadNewProducts();

    if (this.destroyed) return;

    await this.applyFavoriteStatus();

    await jobsRequest;

    if (this.destroyed) return;

    this.homeDataReady = true;

    this.startTrendingAutoScroll();

  }


  // ============================================
  // AFTER VIEW INITIALIZATION
  // ============================================

  ngAfterViewInit(): void {

    if (typeof window === 'undefined') {
      return;
    }

    this.homeViewTimer = setTimeout(() => {

      if (this.destroyed) return;

      this.cdr.detectChanges();

      this.startCounter();

    }, 100);


    // RESTORE PREVIOUS HOME SECTION

    if (this.restoreSection) {

      this.restoreHomeSection();

    }

  }


  // ============================================
  // SAVE HOME PAGE CACHE
  // ============================================

  private saveHomeCache(
    section: HomeSection
  ): void {

    if (typeof window === 'undefined') {
      return;
    }

    if (!this.homeDataReady) {
      return;
    }

    const cache: HomePageCache = {

      heroSliders: [
        ...this.heroSliders
      ],

      browseCategories: [
        ...this.browseCategories()
      ],

      productCategories: [
        ...this.productCategories()
      ],

      serviceCategories: [
        ...this.serviceCategories()
      ],

      featuredBusinesses: [
        ...this.featuredBusinesses()
      ],

      trendingPosts: [
        ...this.trendingPosts()
      ],

      latestProducts: [
        ...this.latestProducts()
      ],

      latestJobs: [
        ...this.latestJobs
      ],

      currentSlide:
        this.currentSlide,

      trendingOffset:
        this.trendingOffset(),

      featuredCardOffset:
        this.featuredCardOffset(),

      selectedSection:
        section,

      scrollPosition:
        window.scrollY

    };

    this.pageCache.set(
      this.cacheKey,
      cache
    );

    console.log(
      'Home section saved:',
      section
    );

  }


  // ============================================
  // RESTORE HOME PAGE CACHE
  // ============================================

  private restoreHomeCache(): boolean {

    const cached =
      this.pageCache.take<HomePageCache>(
        this.cacheKey
      );

    if (!cached) {
      return false;
    }

    this.heroSliders = [
      ...cached.heroSliders
    ];

    this.browseCategories.set([
      ...cached.browseCategories
    ]);

    this.productCategories.set([
      ...cached.productCategories
    ]);

    this.serviceCategories.set([
      ...cached.serviceCategories
    ]);

    this.featuredBusinesses.set([
      ...cached.featuredBusinesses
    ]);

    this.trendingPosts.set([
      ...cached.trendingPosts
    ]);

    this.latestProducts.set([
      ...cached.latestProducts
    ]);

    this.latestJobs = [
      ...cached.latestJobs
    ];

    this.currentSlide =
      cached.currentSlide;

    this.trendingOffset.set(
      cached.trendingOffset
    );

    this.featuredCardOffset.set(
      cached.featuredCardOffset
    );

    this.restoreSection =
      cached.selectedSection;

    this.restoreScrollPosition =
      cached.scrollPosition || 0;


    // DISABLE LOADING SPINNERS

    this.isCategoriesLoading.set(false);

    this.isFeaturedLoading.set(false);

    this.isTrendingLoading.set(false);

    this.isLatestLoading.set(false);

    this.homeDataReady = true;

    console.log(
      'Home cache restored:',
      this.restoreSection
    );

    return true;

  }


  // ============================================
  // RESTORE PREVIOUS HOME SECTION
  // ============================================

  private restoreHomeSection(): void {

    if (typeof window === 'undefined') {
      return;
    }

    let attempts = 0;

    const restore = () => {

      if (this.destroyed) {
        return;
      }

      const section = document.getElementById(
        'home-section-' + this.restoreSection
      );

      if (section) {

        section.scrollIntoView({

          behavior: 'instant',

          block: 'start',

          inline: 'nearest'

        });

        console.log(
          'Home section restored:',
          this.restoreSection
        );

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

      }

    };

    this.restoreTimer =
      setTimeout(restore, 350);

  }


  // ============================================
  // HOME PAGE NAVIGATION
  // ============================================

  goToAllCategories(): void {

    this.router.navigate([
      '/all-categories'
    ]);

  }

  goToProducts(): void {

    this.router.navigate([
      '/products'
    ]);

  }

  goToSubscriptionPlan(): void {

    this.router.navigate(
      ['/my-posts'],
      {
        queryParams: {
          selectBoost: '1'
        }
      }
    );

  }


  // ============================================
  // LOAD HERO SLIDERS
  // ============================================

  async loadHeroSliders(): Promise<void> {

    try {

      const response: any =
        await this.api
          .getActiveHeroSliders()
          .toPromise();

      if (this.destroyed) return;

      this.heroSliders = (

        Array.isArray(response?.data)
          ? response.data
          : []

      ).slice(0, 6);

      this.currentSlide = 0;

      console.log(
        'Hero sliders:',
        this.heroSliders
      );

      this.cdr.detectChanges();

    } catch (error) {

      console.error(
        'Hero slider loading error:',
        error
      );

      this.heroSliders = [];

    }

  }


  // ============================================
  // LOAD LATEST JOBS
  // ============================================

  async loadLatestJobs(): Promise<void> {

    try {

      const result: any =
        await this.api
          .get('/posts?listingType=job')
          .toPromise();

      if (this.destroyed) return;

      const jobs =
        result?.data || [];

      this.latestJobs =
        jobs.slice(0, 5).map((job: any) => ({

          ...job,

          id: String(
            job._id ||
            job.id ||
            ''
          ),

          job_title:

            job.job_title ||

            job.title ||

            '',

          company_name:

            job.company_name ||

            job.contactname ||

            job.sellerId?.fullName ||

            '',

          location:

            job.full_address ||

            job.location?.address ||

            job.location ||

            job.address ||

            '',

          salary:

            job.salary ||

            job.price ||

            0,

          contact_email:

            job.contact_email ||

            job.contactemail ||

            job.sellerId?.email ||

            '',

          contact_phone:

            job.contact_phone ||

            job.contactphone ||

            job.sellerId?.mobile ||

            '',

          job_type:

            job.job_type ||

            job.conditiontype ||

            'job',

          work_mode:

            job.work_mode || ''

        }));

      this.cdr.detectChanges();

    } catch (error) {

      console.error(
        'Latest jobs error:',
        error
      );

      this.latestJobs = [];

    }

  }


  // ============================================
  // OPEN JOB DETAILS
  // ============================================

  openJobDetails(job: any): void {

    console.log(
      'Selected Job:',
      job
    );

    this.router.navigate([

      '/job-details',

      job.id

    ]);

  }


  // ============================================
  // LOAD BROWSE CATEGORIES
  // ============================================

  async loadBrowseCategories(): Promise<void> {

    this.isCategoriesLoading.set(true);

    try {

      const response: any =
        await this.api
          .get('/categories')
          .toPromise();

      if (this.destroyed) return;

      const allCategories =
        (response?.data || []).filter(

          (item: any) =>
            item.isActive === true

        );

      this.browseCategories.set(
        allCategories
      );

      this.productCategories.set(

        allCategories.filter(
          (item: any) =>

            item.availableIn?.includes(
              'product'
            )
        )

      );

      this.serviceCategories.set(

        allCategories.filter(
          (item: any) =>

            item.availableIn?.includes(
              'service'
            )
        )

      );

    } catch (error) {

      console.error(
        'Error loading categories',
        error
      );

      this.browseCategories.set([]);

      this.productCategories.set([]);

      this.serviceCategories.set([]);

    } finally {

      this.isCategoriesLoading.set(false);

    }

  }


  // ============================================
  // LOAD TRENDING SERVICES
  // ============================================

  async loadTrendingPosts(): Promise<void> {

    this.isTrendingLoading.set(true);

    try {

      const response: any =
        await this.api
          .get(
            '/posts?listingType=service&sort=popular'
          )
          .toPromise();

      if (this.destroyed) return;

      const posts =
        (response?.data || []).map((post: any) => ({

          ...post,

          postid: String(

            post._id ||

            post.id ||

            ''

          ),

          image_url:

            post.image_url ||

            (
              Array.isArray(post.images) &&
              post.images.length > 0

                ? post.images[0]

                : ''
            ),

          image_urls:

            post.image_urls ||

            post.images ||

            [],

          location:

            post.location?.city ||

            post.location?.state ||

            post.location ||

            post.address ||

            '',

          userid:

            post.sellerId?._id ||

            post.sellerId ||

            ''

        }));

      this.trendingPosts.set(posts);

      this.trendingOffset.set(0);

    } catch (error) {

      console.error(
        'Error loading service posts:',
        error
      );

      this.trendingPosts.set([]);

    } finally {

      this.isTrendingLoading.set(false);

    }

  }


  // ============================================
  // LOAD FEATURED BUSINESSES
  // ============================================

  async loadFeaturedBusinesses(): Promise<void> {

    this.isFeaturedLoading.set(true);

    try {

      const response: any =
        await this.api
          .get('/posts?isFeatured=true')
          .toPromise();

      if (this.destroyed) return;

      const posts =
        (response?.data || []).map((post: any) => ({

          postid: String(

            post._id ||

            post.id ||

            ''

          ),

          image_url:

            post.image_url ||

            (
              Array.isArray(post.images) &&
              post.images.length > 0

                ? post.images[0]

                : ''
            ),

          image_urls:

            post.image_urls ||

            post.images ||

            [],

          location:

            post.location?.city ||

            post.location?.state ||

            post.location ||

            post.address ||

            '',

          userid:

            post.sellerId?._id ||

            post.sellerId ||

            ''

        }));

      this.featuredBusinesses.set(posts);

      this.featuredCardOffset.set(0);

      this.startFeaturedCardsRotation();

    } catch (error) {

      console.error(
        'Error loading featured businesses:',
        error
      );

      this.featuredBusinesses.set([]);

    } finally {

      this.isFeaturedLoading.set(false);

    }

  }


  // ============================================
  // JOB PAGE NAVIGATION
  // ============================================

  goToJobs(): void {

    this.router.navigate([
      '/job'
    ]);

  }


  // ============================================
  // LOAD LATEST PRODUCTS
  // ============================================

  async loadNewProducts(): Promise<void> {

    this.isLatestLoading.set(true);

    try {

      const response: any =
        await this.api
          .get('/posts?listingType=product')
          .toPromise();

      if (this.destroyed) return;

      const data =
        (response?.data || []).map((item: any) => ({

          ...item,

          postid: String(

            item._id ||

            item.id ||

            ''

          ),

          image_url:

            item.image_url ||

            (
              Array.isArray(item.images) &&
              item.images.length

                ? item.images[0]

                : ''
            ),

          image_urls:

            item.image_urls ||

            item.images ||

            [],

          userid:

            item.sellerId?._id ||

            item.sellerId ||

            ''

        }));

      const featuredIds =
        new Set(

          this.featuredBusinesses().map(
            x => String(x.postid)
          )

        );

      const hotIds =
        new Set(

          this.trendingPosts().map(
            x => String(x.postid)
          )

        );

      this.latestProducts.set(

        data.filter((x: any) =>

          !featuredIds.has(
            String(x.postid)
          ) &&

          !hotIds.has(
            String(x.postid)
          )

        )

      );

    } catch (error) {

      console.error(error);

      this.latestProducts.set([]);

    } finally {

      this.isLatestLoading.set(false);

    }

  }


  // ============================================
  // APPLY FAVOURITE STATUS
  // ============================================

  async applyFavoriteStatus(): Promise<void> {

    const token =
      this.api.getToken();

    if (!token) {

      const clearStatus = (items: any[]) =>
        items.map(item => ({
          ...item,
          isFavourite: false
        }));

      this.featuredBusinesses.update(clearStatus);

      this.trendingPosts.update(clearStatus);

      this.latestProducts.update(clearStatus);

      return;

    }

    try {

      const response: any =
        await this.api
          .get('/favorites')
          .toPromise();

      if (this.destroyed) return;

      const favorites =
        response?.data || [];

      const favoritePostIds = new Set(

        favorites

          .map((favorite: any) =>

            String(

              favorite?.postId?._id ||

              favorite?.postId ||

              ''

            )

          )

          .filter(
            (id: string) => id
          )

      );

      const updateStatus = (items: any[]) =>

        items.map((item: any) => {

          const postId = String(

            item?.postid ||

            item?._id ||

            item?.id ||

            ''

          );

          return {

            ...item,

            isFavourite:
              favoritePostIds.has(postId)

          };

        });

      this.featuredBusinesses.update(
        updateStatus
      );

      this.trendingPosts.update(
        updateStatus
      );

      this.latestProducts.update(
        updateStatus
      );

      this.cdr.detectChanges();

    } catch (error) {

      console.error(
        'Favorite status loading error:',
        error
      );

    }

  }


  // ============================================
  // CATEGORY IMAGE
  // ============================================

  getCategoryImage(category: any): string {

    return (

      category?.iconurl ||

      category?.image_url ||

      'assets/icons/default.png'

    );

  }


  // ============================================
  // FEATURED IMAGE
  // ============================================

  getFeaturedImage(post: any): string {

    const fallback =
      'assets/ads/shop1.jpg';

    if (!post?.image_url) {
      return fallback;
    }

    const separator =
      post.image_url.includes('?')
        ? '&'
        : '?';

    return `${post.image_url}${separator}width=320&height=220&resize=cover&quality=70`;

  }


  // ============================================
  // PORTRAIT FEATURED ADS
  // ============================================

  get portraitFeaturedAds(): any[] {

    const posts =
      this.featuredBusinesses();

    const visibleCount = 4;

    if (posts.length <= visibleCount) {

      return posts;

    }

    const start =
      this.featuredCardOffset() %
      posts.length;

    return Array.from(

      { length: visibleCount },

      (_, index) =>
        posts[
          (start + index) %
          posts.length
        ]

    );

  }


  // ============================================
  // PORTRAIT FEATURED IMAGE
  // ============================================

  getPortraitFeaturedImage(post: any): string {

    return (

      post?.image_url ||

      post?.image_urls?.[0] ||

      post?.images?.[0] ||

      'assets/ads/shop1.jpg'

    );

  }


  // ============================================
  // VISIBLE TRENDING SERVICES
  // ============================================

  getVisibleTrendingPosts(): any[] {

    const posts =
      this.trendingPosts();

    if (!posts.length) {
      return [];
    }

    if (
      posts.length <=
      this.visibleTrendingCount
    ) {

      return posts;

    }

    const start =
      this.trendingOffset();

    const result = [];

    for (
      let i = 0;
      i < this.visibleTrendingCount;
      i++
    ) {

      result.push(

        posts[
          (start + i) %
          posts.length
        ]

      );

    }

    return result;

  }


  // ============================================
  // SERVICE AUTO SLIDING
  // ============================================

  startTrendingAutoScroll(): void {

    this.stopTrendingAutoScroll();

    if (this.destroyed) return;

    this.trendingInterval =
      setInterval(() => {

        const posts =
          this.trendingPosts();

        if (
          posts.length <=
          this.visibleTrendingCount
        ) {

          return;

        }

        this.trendingOffset.update(

          value =>
            (value + 1) %
            posts.length

        );

      }, 2500);

  }


  stopTrendingAutoScroll(): void {

    if (this.trendingInterval) {

      clearInterval(
        this.trendingInterval
      );

      this.trendingInterval = null;

    }

  }


  // ============================================
  // FEATURED CARD AUTO ROTATION
  // ============================================

  startFeaturedCardsRotation(): void {

    this.stopFeaturedCardsRotation();

    if (this.destroyed) return;

    if (
      this.featuredBusinesses().length <= 4
    ) {

      return;

    }

    this.featuredCardsInterval =
      setInterval(() => {

        const total =
          this.featuredBusinesses().length;

        if (total <= 4) {

          this.stopFeaturedCardsRotation();

          this.featuredCardOffset.set(0);

          return;

        }

        this.featuredCardOffset.update(

          offset =>
            (offset + 1) % total

        );

      }, 3000);

  }


  stopFeaturedCardsRotation(): void {

    if (
      this.featuredCardsInterval !== null
    ) {

      clearInterval(
        this.featuredCardsInterval
      );

      this.featuredCardsInterval = null;

    }

  }


  // ============================================
  // TRENDING SERVICE IMAGE
  // ============================================

  getTrendingImage(post: any): string {

    const fallback =
      'assets/ads/shop1.jpg';

    if (!post?.image_url) {

      return fallback;

    }

    const separator =
      post.image_url.includes('?')
        ? '&'
        : '?';

    return `${post.image_url}${separator}width=320&height=220&resize=cover&quality=70`;

  }


  // ============================================
  // LATEST PRODUCT IMAGE
  // ============================================

  getLatestProductImage(post: any): string {

    const fallback =
      'assets/ads/shop1.jpg';

    if (post?.image_url) {

      const separator =
        post.image_url.includes('?')
          ? '&'
          : '?';

      return `${post.image_url}${separator}width=320&height=220&resize=cover&quality=70`;

    }

    if (

      Array.isArray(post?.image_urls) &&

      post.image_urls.length > 0

    ) {

      const firstImage =
        post.image_urls[0];

      if (firstImage) {

        const separator =
          firstImage.includes('?')
            ? '&'
            : '?';

        return `${firstImage}${separator}width=320&height=220&resize=cover&quality=70`;

      }

    }

    return fallback;

  }


  // ============================================
  // GET DISTRICT
  // ============================================

  getDistrict(business: any): string {

    if (!business) {
      return '';
    }

    if (business.district) {

      return business.district;

    }

    if (business.city) {

      return business.city;

    }

    const location =

      business.location ||

      business.address ||

      '';

    if (!location) {

      return '';

    }

    let locationText = '';

    if (typeof location === 'string') {

      locationText = location;

    } else if (
      typeof location === 'object'
    ) {

      locationText =

        location.city ||

        location.address ||

        location.state ||

        '';

    }

    if (!locationText) {

      return '';

    }

    const parts =
      locationText.split(',');

    return parts.length >= 2

      ? parts[
          parts.length - 2
        ].trim()

      : parts[0].trim();

  }


  // ============================================
  // OPEN DETAILS WITH SECTION CACHE
  // ============================================

  openDetails(

    post: any,

    section?: HomeSection

  ): void {

    const postId = String(

      post?.postid ||

      post?._id ||

      post?.id ||

      ''

    );

    if (!postId) {

      return;

    }


    // SAVE THE SELECTED HOME SECTION

    if (section) {

      this.saveHomeCache(section);

    }

    this.router.navigate([

      '/details',

      postId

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
        'Home navigation failed:',
        error
      );

    });

  }


  // ============================================
  // TOGGLE FAVOURITE
  // ============================================

  toggleFavourite(

    item: any,

    event: Event

  ): void {

    event.stopPropagation();

    const token =
      this.api.getToken();

    if (!token) {

      this.router.navigate([
        '/login'
      ]);

      return;

    }

    const postId = String(

      item?.postid ||

      item?._id ||

      item?.id ||

      ''

    );

    if (!postId) {

      console.error(
        'Post id not available:',
        item
      );

      return;

    }

    this.api.post<any>(

      `/favorites/${postId}`,

      {}

    ).subscribe({

      next: (res: any) => {

        if (this.destroyed) return;

        item.isFavourite =

          res?.isFavorite ??

          res?.data?.isFavorite ??

          !item.isFavourite;

        this.cdr.detectChanges();

      },

      error: (error: any) => {

        console.error(
          'Favorite toggle error:',
          error
        );

        if (
          !this.destroyed &&
          error?.status === 401
        ) {

          this.router.navigate([
            '/login'
          ]);

        }

      }

    });

  }


  // ============================================
  // CATEGORY SLIDER
  // ============================================

  slideCategories(
    direction: 'left' | 'right'
  ): void {

    if (!this.categorySlider) {

      return;

    }

    const slider =
      this.categorySlider.nativeElement;

    const scrollAmount =
      slider.clientWidth * 0.75;

    slider.scrollBy({

      left:

        direction === 'right'

          ? scrollAmount

          : -scrollAmount,

      behavior: 'smooth'

    });

  }


  // ============================================
  // OPEN CATEGORY
  // ============================================

  openCategory(category: any): void {

    const categoryName =
      (
        category?.categoryname || ''
      ).toLowerCase();


    // JOB CATEGORY

    if (categoryName === 'job') {

      this.router.navigate([
        '/job'
      ]);

      return;

    }


    // SERVICE CATEGORY

    if (
      category?.category_type === 'service'
    ) {

      this.router.navigate(

        ['/service-list'],

        {
          queryParams: {
            category: category.categoryid
          }
        }

      );

      return;

    }


    // PRODUCT CATEGORY

    if (
      category?.category_type === 'product'
    ) {

      this.router.navigate(

        ['/products'],

        {
          queryParams: {
            category: category.categoryid
          }
        }

      );

      return;

    }


    // DEFAULT SEARCH

    this.router.navigate(

      ['/search'],

      {
        queryParams: {

          category: category.categoryid,

          type: 'all'

        }
      }

    );

  }


  // ============================================
  // CATEGORY IMAGE ERROR
  // ============================================

  onCategoryImageError(event: Event): void {

    const image =
      event.target as HTMLImageElement;

    image.src =
      'assets/category-icons/default-category.png';

  }


  // ============================================
  // PRODUCT CATEGORY
  // ============================================

  openProductCategory(category: any): void {

    this.router.navigate(

      ['/products'],

      {
        queryParams: {
          category: category.categoryid
        }
      }

    );

  }


  // ============================================
  // SERVICE CATEGORY
  // ============================================

  openServiceCategory(category: any): void {

    this.router.navigate(

      ['/service-list'],

      {
        queryParams: {
          category: category.categoryid
        }
      }

    );

  }


  // ============================================
  // HERO SLIDER AUTO PLAY
  // ============================================

  startAutoSlide(): void {

    this.stopAutoSlide();

    if (this.destroyed) return;

    if (this.heroSliders.length <= 1) {

      return;

    }

    this.autoSlideInterval =
      setInterval(() => {

        this.nextSlide();

      }, 3000);

  }


  // ============================================
  // STOP HERO SLIDER
  // ============================================

  stopAutoSlide(): void {

    if (this.autoSlideInterval) {

      clearInterval(
        this.autoSlideInterval
      );

      this.autoSlideInterval = null;

    }

  }


  // ============================================
  // PAUSE AND RESUME SLIDER
  // ============================================

  pauseSlider(): void {

    this.stopAutoSlide();

  }

  resumeSlider(): void {

    this.startAutoSlide();

  }


  // ============================================
  // NEXT HERO SLIDE
  // ============================================

  nextSlide(): void {

    if (this.heroSliders.length === 0) {

      return;

    }

    this.currentSlide =

      (this.currentSlide + 1) %

      this.heroSliders.length;

  }


  // ============================================
  // PREVIOUS HERO SLIDE
  // ============================================

  prevSlide(): void {

    if (this.heroSliders.length === 0) {

      return;

    }

    this.currentSlide =

      (

        this.currentSlide -

        1 +

        this.heroSliders.length

      ) %

      this.heroSliders.length;

  }


  // ============================================
  // HOME PAGE COUNTERS
  // ============================================

  startCounter(): void {

    if (this.destroyed) return;

    clearInterval(
      this.counterInterval
    );

    this.animatedCustomersCount = 1;

    this.animatedProductsCount = 1;

    this.animatedServicesCount = 1;

    this.animatedSellersCount = 1;

    this.customersCount = 1;

    this.productsCount = 1;

    this.servicesCount = 1;

    this.sellersCount = 1;

    this.cdr.detectChanges();

    this.ngZone.runOutsideAngular(() => {

      this.counterInterval =
        setInterval(() => {

          if (this.destroyed) {

            clearInterval(
              this.counterInterval
            );

            return;

          }

          let changed = false;

          if (

            this.animatedCustomersCount <

            this.targetCustomersCount

          ) {

            this.animatedCustomersCount++;

            changed = true;

          }

          if (

            this.animatedProductsCount <

            this.targetProductsCount

          ) {

            this.animatedProductsCount++;

            changed = true;

          }

          if (

            this.animatedServicesCount <

            this.targetServicesCount

          ) {

            this.animatedServicesCount++;

            changed = true;

          }

          if (

            this.animatedSellersCount <

            this.targetSellersCount

          ) {

            this.animatedSellersCount++;

            changed = true;

          }

          this.customersCount =
            this.animatedCustomersCount;

          this.productsCount =
            this.animatedProductsCount;

          this.servicesCount =
            this.animatedServicesCount;

          this.sellersCount =
            this.animatedSellersCount;

          if (changed) {

            this.ngZone.run(() => {

              if (!this.destroyed) {

                this.cdr.detectChanges();

              }

            });

          }

          if (

            this.animatedCustomersCount >=
            this.targetCustomersCount &&

            this.animatedProductsCount >=
            this.targetProductsCount &&

            this.animatedServicesCount >=
            this.targetServicesCount &&

            this.animatedSellersCount >=
            this.targetSellersCount

          ) {

            clearInterval(
              this.counterInterval
            );

          }

        }, 30);

    });

  }


  // ============================================
  // SELECT TAB
  // ============================================

  selectTab(tab: string): void {

    this.activeTab = tab;

    if (tab === 'service-list') {

      this.router.navigate([
        '/service-list'
      ]);

      return;

    }

    if (tab === 'products') {

      this.router.navigate([
        '/products'
      ]);

      return;

    }

    if (tab === 'job') {

      this.router.navigate([
        '/job'
      ]);

    }

    this.router.navigate(

      ['/search'],

      {
        queryParams: {
          type: 'all'
        }
      }

    );

  }


  // ============================================
  // SEARCH PAGE NAVIGATION
  // ============================================

  goToPage(): void {

    const query =
      this.searchQuery?.trim() || '';

    this.router.navigate(

      ['/search'],

      {
        queryParams: {

          q: query,

          type:

            this.activeTab === 'products'

              ? 'product'

              : this.activeTab === 'service-list'

                ? 'service'

                : 'all'

        }
      }

    );

  }


  // ============================================
  // ALL PRODUCT CATEGORIES
  // ============================================

  goToAllProductCategories(): void {

    this.router.navigate([
      '/product-categories'
    ]);

  }


  // ============================================
  // ALL DEALS
  // ============================================

  goToAllDeals(): void {

    this.router.navigate(

      ['/all-listings'],

      {
        queryParams: {
          type: 'all'
        }
      }

    );

  }


  // ============================================
  // PRODUCT SEARCH
  // ============================================

  goToProduct(): void {

    this.router.navigate(

      ['/search'],

      {
        queryParams: {
          type: 'product'
        }
      }

    );

  }


  // ============================================
  // SERVICE SEARCH
  // ============================================

  goToServices(): void {

    this.router.navigate(

      ['/search'],

      {
        queryParams: {
          type: 'service'
        }
      }

    );

  }


  // ============================================
  // ALL SERVICE CATEGORIES
  // ============================================

  goToAllServiceCategories(): void {

    this.router.navigate([
      '/service-categories'
    ]);

  }


  // ============================================
  // SEARCH PLACEHOLDER
  // ============================================

  getSearchPlaceholder(): string {

    if (this.activeTab === 'products') {

      return 'Search products like cars, mobiles, furniture...';

    }

    if (

      this.activeTab === 'services' ||

      this.activeTab === 'service-list'

    ) {

      return 'Search services like plumbing, electrician, tutors...';

    }

    return 'Search products and services...';

  }


  // ============================================
  // VOICE SEARCH
  // ============================================

  startVoiceSearch(): void {

    if (typeof window === 'undefined') {

      return;

    }

    const SpeechRecognition =

      (window as any).SpeechRecognition ||

      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {

      alert(
        'Your browser does not support voice search.'
      );

      return;

    }

    this.recognition =
      new SpeechRecognition();

    this.recognition.lang =
      'en-US';

    this.recognition.interimResults =
      false;

    this.recognition.maxAlternatives =
      1;

    this.recognition.start();

    this.recognition.onresult =
      (event: any) => {

        const transcript =
          event.results[0][0].transcript;

        this.searchQuery = transcript;

        this.goToPage();

      };

    this.recognition.onerror =
      (event: any) => {

        console.error(
          'Speech recognition error',
          event.error
        );

      };

  }


  // ============================================
  // CHECK CURRENT USER POST
  // ============================================

  isMyPost(post: any): boolean {

    return String(

      post?.userid || ''

    ) === String(

      this.currentUserId() || ''

    );

  }


  // ============================================
  // COMPONENT DESTROY
  // ============================================

  ngOnDestroy(): void {

    this.destroyed = true;

    this.stopAutoSlide();

    clearInterval(
      this.counterInterval
    );

    this.stopTrendingAutoScroll();

    this.stopFeaturedCardsRotation();

    if (this.restoreTimer !== null) {

      clearTimeout(
        this.restoreTimer
      );

    }

    if (this.homeViewTimer !== null) {

      clearTimeout(
        this.homeViewTimer
      );

    }

  }

}
