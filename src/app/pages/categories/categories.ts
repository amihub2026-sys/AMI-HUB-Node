import {
  Component,
  ElementRef,
  ViewChild,
  signal,
  computed,
  OnInit,
  Input,
  Output,
  EventEmitter,
  HostListener
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';


@Component({
  selector: 'app-categories',

  standalone: true,

  imports: [
    CommonModule
  ],

  templateUrl: './categories.html',

  styleUrls: ['./categories.css']
})


export class Category implements OnInit {


  // ==========================================
  // COMPONENT INPUTS
  // ==========================================

  @Input()
  categoryType: 'product' | 'service' | 'all' = 'all';

  @Input()
  navigationMode: 'home' | 'parent' = 'parent';


  // ==========================================
  // COMPONENT OUTPUT
  // ==========================================

  @Output()
  categorySelected = new EventEmitter<any>();


  @ViewChild('categorySlider')
  categorySlider!: ElementRef<HTMLDivElement>;


  constructor(
    private router: Router,
    private api: ApiService
  ) {}


  // ==========================================
  // CATEGORY DATA
  // ==========================================

  browseCategories = signal<any[]>([]);

  productCategories = signal<any[]>([]);

  serviceCategories = signal<any[]>([]);

  isCategoriesLoading = signal(false);


  // ==========================================
  // RESPONSIVE CATEGORY PAGINATION
  // ==========================================

  categoriesPerRow = signal(13);

  currentCategoryPage = signal(0);

  private touchStartX: number | null = null;

  private touchStartY: number | null = null;


  // MAXIMUM TWO ROWS

  categoriesPerPage = computed(() => {

    return this.categoriesPerRow() * 2;

  });


  // TOTAL CATEGORY PAGES

  totalCategoryPages = computed(() => {

    return Math.ceil(

      this.browseCategories().length /
      this.categoriesPerPage()

    );

  });


  // CURRENT VISIBLE CATEGORIES

  visibleCategoryPage = computed(() => {

    const start =

      this.currentCategoryPage() *
      this.categoriesPerPage();

    const end =

      start + this.categoriesPerPage();

    return this.browseCategories().slice(
      start,
      end
    );

  });


  // LEFT ARROW VISIBILITY

  canSlideLeft = computed(() => {

    return this.currentCategoryPage() > 0;

  });


  // RIGHT ARROW VISIBILITY

  canSlideRight = computed(() => {

    return (

      this.currentCategoryPage() <
      this.totalCategoryPages() - 1

    );

  });


  // ==========================================
  // INITIALIZATION
  // ==========================================

  ngOnInit(): void {

    this.updateCategoryLayout();

    this.loadBrowseCategories();

  }


  // ==========================================
  // WINDOW RESIZE
  // ==========================================

  @HostListener('window:resize')

  onWindowResize(): void {

    this.updateCategoryLayout();

  }


  // ==========================================
  // RESPONSIVE COLUMN COUNT
  // ==========================================

  updateCategoryLayout(): void {

    // SSR SAFETY

    if (typeof window === 'undefined') {

      return;

    }


    const screenWidth = window.innerWidth;

    let columns = 13;


    // MOBILE

    if (screenWidth <= 768) {

      columns = 4;

    }

    // TABLET

    else if (screenWidth <= 1024) {

      columns = 5;

    }

    // DESKTOP

    else {

      columns = 13;

    }


    // RESET PAGE ONLY WHEN COLUMN COUNT CHANGES

    if (this.categoriesPerRow() !== columns) {

      this.categoriesPerRow.set(columns);

      this.currentCategoryPage.set(0);

    }

  }


  // ==========================================
  // LOAD CATEGORY DATA
  // ==========================================

  async loadBrowseCategories() {

    this.isCategoriesLoading.set(true);


    this.api.get<any>('/categories')
      .subscribe({

        next: (res) => {

          console.log(
            'MONGO CATEGORIES:',
            res
          );


          const allCategories =

            (res.data || [])

              .filter(
                (item: any) =>
                  item.isActive === true
              )

              .map((item: any) => ({

                ...item,

                // KEEP EXISTING HTML NAMES

                categoryname: item.categoryName,

                iconurl: item.icon,

                image_url: item.image

              }));


          let visibleCategories = allCategories;


          // PRODUCT CATEGORY FILTER

          if (this.categoryType === 'product') {

            visibleCategories = allCategories.filter(

              (item: any) =>
                item.availableIn?.includes('product')

            );

          }


          // SERVICE CATEGORY FILTER

          if (this.categoryType === 'service') {

            visibleCategories = allCategories.filter(

              (item: any) =>
                item.availableIn?.includes('service')

            );

          }


          // SET CATEGORY DATA

          this.browseCategories.set(
            visibleCategories
          );


          this.productCategories.set(

            allCategories.filter(

              (item: any) =>
                item.availableIn?.includes('product')

            )

          );


          this.serviceCategories.set(

            allCategories.filter(

              (item: any) =>
                item.availableIn?.includes('service')

            )

          );


          // RESET TO FIRST CATEGORY PAGE

          this.currentCategoryPage.set(0);

          this.isCategoriesLoading.set(false);

        },


        error: (err) => {

          console.error(
            'CATEGORY LOAD ERROR:',
            err
          );


          this.browseCategories.set([]);

          this.productCategories.set([]);

          this.serviceCategories.set([]);

          this.currentCategoryPage.set(0);

          this.isCategoriesLoading.set(false);

        }

      });

  }


  // ==========================================
  // CATEGORY IMAGE
  // ==========================================

  getCategoryImage(category: any): string {

    return (

      category?.icon ||

      category?.image ||

      'assets/icons/default.png'

    );

  }


  // ==========================================
  // CATEGORY SLIDER
  // ==========================================

  slideCategories(
    direction: 'left' | 'right'
  ): void {


    // NEXT CATEGORY PAGE

    if (
      direction === 'right' &&
      this.canSlideRight()
    ) {

      this.currentCategoryPage.update(
        page => page + 1
      );

    }


    // PREVIOUS CATEGORY PAGE

    else if (
      direction === 'left' &&
      this.canSlideLeft()
    ) {

      this.currentCategoryPage.update(
        page => page - 1
      );

    }

  }


  // ==========================================
  // MOBILE TOUCH SWIPE START
  // ==========================================

  onCategoryTouchStart(event: TouchEvent): void {

    const touch = event.touches[0];

    if (!touch) {

      return;

    }

    this.touchStartX = touch.clientX;

    this.touchStartY = touch.clientY;

  }


  // ==========================================
  // MOBILE TOUCH SWIPE END
  // ==========================================

  onCategoryTouchEnd(event: TouchEvent): void {

    const touch = event.changedTouches[0];

    if (
      !touch ||
      this.touchStartX === null ||
      this.touchStartY === null
    ) {

      this.onCategoryTouchCancel();

      return;

    }


    const differenceX =

      this.touchStartX - touch.clientX;


    const differenceY =

      this.touchStartY - touch.clientY;


    this.onCategoryTouchCancel();


    // IGNORE SMALL MOVEMENTS AND VERTICAL SCROLLING

    if (
      Math.abs(differenceX) < 50 ||
      Math.abs(differenceX) <= Math.abs(differenceY)
    ) {

      return;

    }


    if (differenceX > 0) {

      this.slideCategories('right');

    }

    else {

      this.slideCategories('left');

    }

  }


  onCategoryTouchCancel(): void {

    this.touchStartX = null;

    this.touchStartY = null;

  }


  // ==========================================
  // OPEN CATEGORY - EXISTING LOGIC
  // ==========================================

  openCategory(cat: any): void {


    const categoryId = String(

      cat?._id ||

      cat?.categoryid ||

      cat?.id ||

      ''

    );


    if (!categoryId) {

      console.error(
        'Category ID missing:',
        cat
      );

      return;

    }


    // SEND SELECTED CATEGORY TO PARENT

    this.categorySelected.emit(cat);


    // PRODUCT AND SERVICE LIST STAY ON SAME PAGE

    if (this.navigationMode === 'parent') {

      return;

    }


    // HOME PAGE CATEGORY NAVIGATION

    this.router.navigate(['/search'], {

      queryParams: {

        categoryId: categoryId,

        type: 'all'

      }

    });

  }


  // ==========================================
  // IMAGE ERROR FALLBACK
  // ==========================================

  onCategoryImageError(event: Event): void {

    const image =

      event.target as HTMLImageElement;


    const fallback =

      'assets/category-icons/default-category.png';


    // AVOID REPEATED IMAGE ERROR

    if (
      image.getAttribute('src') !== fallback
    ) {

      image.src = fallback;

    }

  }


  // ==========================================
  // PRODUCT CATEGORY - EXISTING LOGIC
  // ==========================================

  openProductCategory(category: any) {

    this.router.navigate(

      ['/product-list'],

      {

        queryParams: {

          category: category.categoryid

        }

      }

    );

  }


  // ==========================================
  // SERVICE CATEGORY - EXISTING LOGIC
  // ==========================================

  openServiceCategory(category: any) {

    this.router.navigate(

      ['/service-list'],

      {

        queryParams: {

          category: category.categoryid

        }

      }

    );

  }


}