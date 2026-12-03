import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  Component,
  OnInit,
  PLATFORM_ID,
  inject,
  signal
} from '@angular/core';

import { Router, RouterModule } from '@angular/router';

import { PostDraftService } from '../../services/post-draft.service';
import { SnackbarService } from '../../services/snackbar.service';
import { ApiService } from '../../services/api.service';

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface PaymentPayload {
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

interface VerifiedPaymentPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './payment.html',
  styleUrls: ['./payment.css']
})

export class Payment implements OnInit {

  private router = inject(Router);

  private platformId = inject(PLATFORM_ID);

  private postDraftService = inject(PostDraftService);

  private snackbar = inject(SnackbarService);

  private api = inject(ApiService);

  private isBrowser = isPlatformBrowser(this.platformId);


  // ==========================================
  // PAYMENT STATES
  // ==========================================

  isPaying = signal(false);

  paymentSuccess = signal(false);

  paymentFailed = signal(false);

  errorMessage = signal('');

  isRetryingSave = signal(false);


  // ==========================================
  // PAYMENT DATA
  // ==========================================

  planData: any = null;

  postData: any = null;

  isAdminPosting = false;

  selectedUser: any = null;


  // USE MATCHING RAZORPAY TEST KEY

  private readonly razorpayKey =
    'rzp_live_S7g9JgHJea4xYt';


  private readonly verifiedPaymentStorageKey =
    'verified_payment_payload';

  private readonly featureEditContextStorageKey =
    'feature_edit_post_context';


  // ==========================================
  // INITIALIZATION
  // ==========================================

  async ngOnInit(): Promise<void> {

    if (!this.isBrowser) return;

    const state = {
      ...(history.state || {}),
      ...(this.router.getCurrentNavigation()?.extras?.state || {})
    };

    this.isAdminPosting =
      state['isAdminPosting'] === true;

    this.selectedUser =
      state['selectedUser'] || null;

    if (
      this.isAdminPosting &&
      !this.selectedUser?._id
    ) {

      this.errorMessage.set(
        'Selected user details are missing. Please reopen the post form.'
      );

      return;

    }

    await this.loadStoredData();

    this.loadRazorpayScript();

    this.restoreVerifiedPaymentState();

  }


  // ==========================================
  // LOAD STORED PAYMENT DATA
  // ==========================================

  async loadStoredData(): Promise<void> {

    try {

      const rawPlan =
        localStorage.getItem('selected_plan_payload');

      const rawPost =
        localStorage.getItem('pending_post_payload');

      const rawFeatureEditContext =
        localStorage.getItem(
          this.featureEditContextStorageKey
        );

      this.planData =
        rawPlan ? JSON.parse(rawPlan) : null;

      this.postData =
        rawPost ? JSON.parse(rawPost) : null;


      const isFeaturedFlow =
        this.isFeaturedPlanFlow();


      if (
        !this.postData &&
        isFeaturedFlow &&
        rawFeatureEditContext
      ) {

        const featureEditContext =
          JSON.parse(rawFeatureEditContext);

        if (featureEditContext?.postData) {

          this.postData =
            featureEditContext.postData;

        } else if (featureEditContext?.postId) {

          const fetchedPost =
            await this.fetchPostById(
              String(featureEditContext.postId)
            );

          if (fetchedPost) {

            this.postData = fetchedPost;

          }

        }

      }


      const existingPostId =
        this.postData?._id ||
        this.postData?.postid ||
        this.postData?.id ||
        '';


      if (
        (!this.postData || !existingPostId) &&
        isFeaturedFlow
      ) {

        const postIdFromPlan = String(
          this.planData?.postId ||
          this.planData?.post_id ||
          this.planData?.selected_post_id ||
          ''
        );

        if (postIdFromPlan) {

          const fetchedPost =
            await this.fetchPostById(
              postIdFromPlan
            );

          if (fetchedPost) {

            this.postData = fetchedPost;

          }

        }

      }


      if (!this.postData) {

        this.errorMessage.set(
          'Post details not found. Please fill the form again.'
        );

      }

    } catch (error) {

      console.error(
        'Error loading payment data:',
        error
      );

      this.errorMessage.set(
        'Unable to load payment details.'
      );

    }

  }


  // ==========================================
  // FETCH EXISTING POST
  // ==========================================

  private async fetchPostById(
    postId: string
  ): Promise<any | null> {

    try {

      const res: any = await this.api
        .get(`/posts/${postId}`)
        .toPromise();

      return res?.data || null;

    } catch (error) {

      console.error(
        'FETCH POST ERROR:',
        error
      );

      return null;

    }

  }


  // ==========================================
  // RESTORE PREVIOUS PAYMENT
  // ==========================================

  private restoreVerifiedPaymentState(): void {

    try {

      const raw = localStorage.getItem(
        this.verifiedPaymentStorageKey
      );

      if (!raw) return;

      const payment = JSON.parse(raw);

      if (payment?.razorpay_payment_id) {

        this.paymentFailed.set(true);

        this.errorMessage.set(
          'A previous payment is pending recovery. Click Retry Save Post. Do not pay again.'
        );

      }

    } catch (error) {

      console.error(
        'Error restoring payment state:',
        error
      );

    }

  }


  // ==========================================
  // SAVE PAYMENT RECEIPT BEFORE VERIFICATION
  // ==========================================

  private savePendingPaymentState(
    payload: VerifiedPaymentPayload
  ): void {

    localStorage.setItem(

      this.verifiedPaymentStorageKey,

      JSON.stringify({

        ...payload,

        verified: false,

        planId: this.getSelectedPlanId(),

        planType: this.isFeaturedPlanFlow()
          ? 'boost'
          : 'subscription',

        savedAt: new Date().toISOString()

      })

    );

  }


  // ==========================================
  // SAVE VERIFIED PAYMENT RECEIPT
  // ==========================================

  private saveVerifiedPaymentState(
    payload: VerifiedPaymentPayload
  ): void {

    localStorage.setItem(

      this.verifiedPaymentStorageKey,

      JSON.stringify({

        ...payload,

        verified: true,

        planId: this.getSelectedPlanId(),

        planType: this.isFeaturedPlanFlow()
          ? 'boost'
          : 'subscription',

        savedAt: new Date().toISOString()

      })

    );

  }


  // ==========================================
  // CLEAR PAYMENT STATE
  // ==========================================

  private clearVerifiedPaymentState(): void {

    try {

      localStorage.removeItem(
        this.verifiedPaymentStorageKey
      );

    } catch (error) {

      console.error(
        'Error clearing payment state:',
        error
      );

    }

  }


  // ==========================================
  // LOAD RAZORPAY SDK
  // ==========================================

  private loadRazorpayScript(): void {

    if (!this.isBrowser) return;

    const existing = document.getElementById(
      'razorpay-checkout-js'
    );

    if (existing) return;

    const script =
      document.createElement('script');

    script.id =
      'razorpay-checkout-js';

    script.src =
      'https://checkout.razorpay.com/v1/checkout.js';

    script.async = true;

    document.body.appendChild(script);

  }


  // ==========================================
  // GET SELECTED PLAN ID
  // ==========================================

  private getSelectedPlanId(): string | null {

    if (this.isFeaturedPlanFlow()) {

      return (

        this.planData?.boost_plan_id ||

        this.planData?.featured_plan_id ||

        this.planData?._id ||

        this.planData?.boostPlanId ||

        this.planData?.plan_id ||

        null

      );

    }

    return (

      this.planData?.subscriptionplanid ||

      this.planData?._id ||

      this.planData?.planId ||

      this.planData?.plan_id ||

      null

    );

  }


  // ==========================================
  // GET SELECTED PLAN NAME
  // ==========================================

  private getSelectedPlanName(): string {

    return (

      this.planData?.boostName ||

      this.planData?.boost_name ||

      this.planData?.featured_plan_name ||

      this.planData?.planName ||

      this.planData?.plan_name ||

      'Selected Plan'

    );

  }


  // ==========================================
  // CHECK FEATURED PLAN
  // ==========================================

  private getSelectedPlanIsFeatured(): boolean {

    if (
      typeof this.planData?.isfeatured === 'boolean'
    ) {

      return this.planData.isfeatured;

    }

    if (
      typeof this.planData?.is_featured === 'boolean'
    ) {

      return this.planData.is_featured;

    }

    return this.isFeaturedPlanFlow();

  }


  private isFeaturedPlanFlow(): boolean {

    return !!(

      this.planData?.boost_plan_id ||

      this.planData?.featured_plan_id ||

      this.planData?.isfeatured === true ||

      this.planData?.is_featured === true

    );

  }


  private isExistingPostFeaturedFlow(): boolean {

    const postId =

      this.postData?._id ||

      this.postData?.postid ||

      this.postData?.id ||

      this.planData?.postId ||

      '';

    return this.isFeaturedPlanFlow() && !!postId;

  }


  private isSubscriptionPlanFlow(): boolean {

    return !this.isFeaturedPlanFlow();

  }


  // ==========================================
  // TEMPLATE GETTERS
  // ==========================================

  get planName(): string {

    return this.getSelectedPlanName();

  }


  get amount(): number {

    const value = Number(

      this.planData?.amount ??

      this.planData?.price ??

      0

    );

    return Number.isFinite(value)
      ? value
      : 0;

  }


  get postTitle(): string {

    return this.postData?.title || 'Your Ad';

  }


  get adType(): string {

    return (

      this.postData?.listingType ||

      this.postData?.adtype ||

      this.postData?.conditiontype ||

      this.planData?.ad_type ||

      'post'

    );

  }


  get sellerName(): string {

    return (

      this.postData?.sellerId?.fullName ||

      this.postData?.fullName ||

      this.postData?.contactname ||

      this.postData?.name ||

      'User'

    );

  }


  get sellerEmail(): string {

    return (

      this.postData?.sellerId?.email ||

      this.postData?.email ||

      this.postData?.contactemail ||

      ''

    );

  }


  get sellerPhone(): string {

    return (

      this.postData?.sellerId?.mobile ||

      this.postData?.mobile ||

      this.postData?.contactphone ||

      this.postData?.whatsappnumber ||

      ''

    );

  }


  // ==========================================
  // HELPERS
  // ==========================================

  private isValidFile(
    file: unknown
  ): file is File {

    return !!file && file instanceof File;

  }


  private async getAccessToken(): Promise<string | null> {

    return localStorage.getItem(

      this.isAdminPosting
        ? 'adminToken'
        : 'token'

    );

  }


  private parseJsonArray<T = any>(
    value: any
  ): T[] {

    if (Array.isArray(value)) {

      return value;

    }

    if (
      typeof value === 'string' &&
      value.trim()
    ) {

      try {

        const parsed = JSON.parse(value);

        return Array.isArray(parsed)
          ? parsed
          : [];

      } catch {

        return [];

      }

    }

    return [];

  }


  private getErrorMessage(
    error: any,
    fallback: string
  ): string {

    return (

      error?.error?.message ||

      error?.message ||

      fallback

    );

  }


  // ==========================================
  // UPLOAD MAIN PHOTO
  // ==========================================

  private async uploadMainPhoto(

    uploadedFiles: {
      bucket: string;
      url: string;
    }[]

  ): Promise<string> {

    const file =
      this.postDraftService.getMainPhoto();

    if (!this.isValidFile(file)) {

      return '';

    }

    const response: any = await this.api

      .uploadImage(
        file,
        'main-images',
        this.isAdminPosting
      )

      .toPromise();

    const url = response?.publicUrl;

    if (!url) {

      throw new Error(
        'Main image upload failed'
      );

    }

    uploadedFiles.push({

      bucket: 'main-images',

      url

    });

    return url;

  }


  // ==========================================
  // UPLOAD ADDITIONAL IMAGES
  // ==========================================

  private async uploadOtherImages(

    uploadedFiles: {
      bucket: string;
      url: string;
    }[]

  ): Promise<string[]> {

    const files = this.postDraftService

      .getOtherImages()

      .filter(
        (file): file is File =>
          this.isValidFile(file)
      )

      .slice(0, 5);


    if (!files.length) {

      return [];

    }

    const urls: string[] = [];


    for (const file of files) {

      const response: any = await this.api

        .uploadImage(
          file,
          'additional-images',
          this.isAdminPosting
        )

        .toPromise();

      const url = response?.publicUrl;

      if (!url) {

        throw new Error(
          'Additional image upload failed'
        );

      }

      uploadedFiles.push({

        bucket: 'additional-images',

        url

      });

      urls.push(url);

    }

    return urls;

  }


  // ==========================================
  // UPLOAD VIDEOS
  // ==========================================

  private async uploadVideos(

    uploadedFiles: {
      bucket: string;
      url: string;
    }[]

  ): Promise<string[]> {

    const files = this.postDraftService

      .getVideos()

      .filter(
        (file): file is File =>
          this.isValidFile(file)
      )

      .slice(0, 2);


    if (!files.length) {

      return [];

    }

    const urls: string[] = [];


    for (const file of files) {

      const response: any = await this.api

        .uploadImage(
          file,
          'videos',
          this.isAdminPosting
        )

        .toPromise();

      const url = response?.publicUrl;

      if (!url) {

        throw new Error(
          'Video upload failed'
        );

      }

      uploadedFiles.push({

        bucket: 'videos',

        url

      });

      urls.push(url);

    }

    return urls;

  }


  // ==========================================
  // BUILD SERVICE CATALOG
  // ==========================================

  private async buildCatalog(

    uploadedFiles: {
      bucket: string;
      url: string;
    }[]

  ): Promise<
    Array<{
      title: string;
      price: number;
      image: string;
    }>
  > {

    const blocks =
      this.postDraftService.getServiceBlocks();

    const result: Array<{
      title: string;
      price: number;
      image: string;
    }> = [];


    for (const block of blocks) {

      if (
        !block.title ||
        block.price == null
      ) {

        continue;

      }

      let imageUrl = '';


      if (this.isValidFile(block.image)) {

        const response: any = await this.api

          .uploadImage(
            block.image,
            'service-images',
            this.isAdminPosting
          )

          .toPromise();

        const url = response?.publicUrl;

        if (!url) {

          throw new Error(
            'Catalog image upload failed'
          );

        }

        uploadedFiles.push({

          bucket: 'service-images',

          url

        });

        imageUrl = url;

      }


      result.push({

        title: block.title,

        price: Number(block.price),

        image: imageUrl

      });

    }

    return result;

  }


  // ==========================================
  // SAVE BOOST ENTRY
  // ==========================================

  private async saveBoostEntry(

    paymentPayload: PaymentPayload = {}

  ): Promise<void> {

    const postId = String(

      this.postData?._id ||

      this.postData?.postid ||

      this.postData?.id ||

      this.planData?.postId ||

      ''

    );

    if (!postId) {

      throw new Error(
        'Post ID not found for featured ad'
      );

    }


    const planId =
      this.getSelectedPlanId();

    const planName =
      this.getSelectedPlanName();

    const durationDays = Number(

      this.planData?.durationDays ||

      this.planData?.duration_days ||

      1

    );


    const startDate = new Date();

    const endDate = new Date();

    endDate.setDate(

      startDate.getDate() + durationDays

    );


    const userId =

      localStorage.getItem('userId') ||

      localStorage.getItem('userid') ||

      null;


    const boostPayload = {

      userId,

      postId,

      ad_type:

        this.postData?.adtype ||

        this.postData?.conditiontype ||

        this.adType,

      boost_plan_id: planId,

      boost_name: planName,

      amount: this.amount,

      paymentstatus: 'paid',

      razorpay_payment_id:

        paymentPayload.razorpay_payment_id ||
        null,

      razorpay_order_id:

        paymentPayload.razorpay_order_id ||
        null,

      razorpay_signature:

        paymentPayload.razorpay_signature ||
        null,

      startdate:
        startDate.toISOString(),

      enddate:
        endDate.toISOString(),

      isactive: true,

      createdon:
        new Date().toISOString()

    };


    const response: any = await this.api

      .post(
        '/boost-plans/purchase',
        boostPayload
      )

      .toPromise();


    if (response?.success === false) {

      throw new Error(

        response?.message ||

        'Unable to activate featured plan'

      );

    }

  }


  // ==========================================
  // UPDATE EXISTING FEATURED POST
  // ==========================================

  private async updateExistingPostAsFeatured(

    paymentPayload: PaymentPayload = {}

  ): Promise<void> {

    const postId = String(

      this.postData?._id ||

      this.postData?.postid ||

      this.postData?.id ||

      this.planData?.postId ||

      ''

    );

    if (!postId) {

      throw new Error(
        'Post ID not found'
      );

    }


    // Temporarily prevent direct featured activation
    // until backend boost authorization is secured.

    throw new Error(
      'Featured payment activation is temporarily unavailable. Contact support.'
    );

  }


  // ==========================================
  // INSERT NEW POST AFTER PAYMENT
  // ==========================================

  private async insertNewPostAfterPayment(

    paymentPayload: PaymentPayload = {}

  ): Promise<void> {

    const uploadedFiles: {
      bucket: string;
      url: string;
    }[] = [];


    try {

      const pendingPost =
        this.postData || {};


      const savedCustomFields = JSON.parse(

        localStorage.getItem(
          'pending_custom_fields'
        ) || '[]'

      );


      const selectedIsFeatured =
        this.getSelectedPlanIsFeatured();


      // MAIN IMAGE

      const mainPhoto =

        pendingPost.image_url ||

        await this.uploadMainPhoto(
          uploadedFiles
        );


      // ADDITIONAL IMAGES

      let otherImages =
        this.parseJsonArray<string>(
          pendingPost.image_urls
        );


      if (!otherImages.length) {

        otherImages =
          await this.uploadOtherImages(
            uploadedFiles
          );

      }


      // VIDEOS

      let videos =
        this.parseJsonArray<string>(
          pendingPost.video_urls
        );


      if (!videos.length) {

        videos =
          await this.uploadVideos(
            uploadedFiles
          );

      }


      // SERVICE CATALOG

      const catalog =
        await this.buildCatalog(
          uploadedFiles
        );


      // FINAL POST DATA

      const finalPayload: any = {

        title:
          pendingPost.title,

        categoryId:
          pendingPost.categoryId,

        subcategoryId:
          pendingPost.subcategoryId || null,

        listingType:
          pendingPost.listingType || 'service',

        description:
          pendingPost.description || '',

        price:
          Number(pendingPost.price || 0),

        images: [

          mainPhoto,

          ...otherImages

        ].filter(Boolean),

        videos,

        catalog,

        location:
          pendingPost.location || {},

        customFields:
          savedCustomFields,

        isFeatured:
          selectedIsFeatured,

        status:
          'pending'

      };


      delete finalPayload.postid;

      delete finalPayload.id;


      const response: any = await this.api

        .post(
          '/posts',
          finalPayload
        )

        .toPromise();


      if (response?.success === false) {

        throw new Error(

          response?.message ||

          'Unable to save post'

        );

      }

    } catch (error: any) {

      console.error(
        'Payment/save error:',
        error
      );


      for (
        const file of uploadedFiles.reverse()
      ) {

        console.log(
          'R2 cleanup skipped:',
          file.url
        );

      }

      throw error;

    }

  }


  // ==========================================
  // CREATE / VALIDATE USER SUBSCRIPTION
  // ==========================================

  private async createUserSubscription(): Promise<void> {

    if (!this.isSubscriptionPlanFlow()) {

      return;

    }


    const selectedPlanId = String(

      this.getSelectedPlanId() || ''

    );


    if (!selectedPlanId) {

      throw new Error(
        'Subscription plan ID not found.'
      );

    }


    // GET CURRENT USER SUBSCRIPTION

    let existing: any = null;


    try {

      const res: any = await this.api

        .get('/subscriptions/my-subscription')

        .toPromise();


      existing = res?.data || null;

    } catch (error: any) {

      if (error?.status !== 404) {

        throw error;

      }

    }


    const expiryMs = new Date(

      existing?.expiryDate || 0

    ).getTime();


    const validSubscription =

      existing?.status === 'active' &&

      Number.isFinite(expiryMs) &&

      expiryMs > Date.now();


    // ======================================
    // PAID SUBSCRIPTION
    // ======================================

    if (this.amount > 0) {

      const activePlanId = String(

        existing?.planId?._id ||

        existing?.planId ||

        ''

      );


      const rawPayment =
        localStorage.getItem(
          this.verifiedPaymentStorageKey
        );


      const verifiedPayment = rawPayment

        ? JSON.parse(rawPayment)

        : null;


      if (

        validSubscription &&

        existing?.paymentStatus === 'paid' &&

        activePlanId === selectedPlanId &&

        verifiedPayment?.verified === true &&

        !!verifiedPayment?.razorpay_order_id &&

        !!verifiedPayment?.razorpay_payment_id &&

        existing?.razorpayOrderId ===
          verifiedPayment.razorpay_order_id &&

        existing?.razorpayPaymentId ===
          verifiedPayment.razorpay_payment_id &&

        Number(existing.remainingPosts) > 0

      ) {

        console.log(
          'Paid subscription activated successfully'
        );

        return;

      }


      throw new Error(
        'Paid subscription is not active. Do not pay again.'
      );

    }


    // ======================================
    // EXISTING FREE SUBSCRIPTION
    // ======================================

    if (

      validSubscription &&

      Number(existing.remainingPosts) > 0

    ) {

      console.log(
        'Existing active subscription is eligible for posting'
      );

      return;

    }


    // DO NOT RESET OLD FREE SUBSCRIPTIONS

    if (existing) {

      const reason = validSubscription

        ? 'Your subscription has no remaining posts.'

        : 'Your subscription is expired or inactive.';


      throw new Error(

        `${reason} Please renew or contact the administrator.`

      );

    }


    // ======================================
    // CREATE NEW FREE SUBSCRIPTION
    // ======================================

    const response: any = await this.api

      .post('/subscriptions/create', {

        planId: selectedPlanId

      })

      .toPromise();


    if (response?.success !== true) {

      throw new Error(

        response?.message ||

        'Failed to activate free subscription'

      );

    }


    const created = response?.data;


    const createdExpiry = new Date(

      created?.expiryDate || 0

    ).getTime();


    if (

      created?.status !== 'active' ||

      !Number.isFinite(createdExpiry) ||

      createdExpiry <= Date.now() ||

      Number(created?.remainingPosts) <= 0

    ) {

      throw new Error(
        'Free subscription has no valid posting allowance.'
      );

    }


    console.log(
      'Free subscription activated successfully'
    );

  }


  // ==========================================
  // SAVE POST AFTER PAYMENT
  // ==========================================

  private async savePostAfterPayment(

    paymentPayload: PaymentPayload = {}

  ): Promise<void> {

    try {

      if (this.isFeaturedPlanFlow()) {

        throw new Error(
          'Featured activation is temporarily unavailable.'
        );

      }


      // VALIDATE SUBSCRIPTION

      await this.createUserSubscription();


      // CREATE POST

      await this.insertNewPostAfterPayment(
        paymentPayload
      );


      // CLEAR PAYMENT STORAGE ONLY AFTER SUCCESS

      this.clearVerifiedPaymentState();


      localStorage.removeItem(
        'pending_post_payload'
      );

      localStorage.removeItem(
        'selected_plan_payload'
      );

      localStorage.removeItem(
        'pending_service_catalog_payload'
      );

      localStorage.removeItem(
        'pending_post_flow'
      );

      localStorage.removeItem(
        'pending_post_type'
      );

      localStorage.removeItem(
        'pending_post_userid'
      );

      localStorage.removeItem(
        this.featureEditContextStorageKey
      );

      localStorage.removeItem(
        'current_payment_subscription_created'
      );


      this.postDraftService.clearDraft();


      this.paymentSuccess.set(true);

      this.paymentFailed.set(false);

      this.errorMessage.set('');


      this.snackbar.show(

        this.amount <= 0

          ? 'Free post saved!'

          : 'Payment confirmed & post saved!',

        'success'

      );

    } catch (error: any) {

      console.error(
        'Final savePostAfterPayment error:',
        error
      );


      this.paymentFailed.set(true);


      const msg = this.getErrorMessage(

        error,

        'Unable to save post.'

      );


      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');

      throw error;

    }

  }


  // ==========================================
  // VERIFY PAYMENT ON BACKEND
  // ==========================================

  private async verifyPaymentOnBackend(

    payload: VerifiedPaymentPayload

  ): Promise<void> {


    if (

      !payload.razorpay_order_id ||

      !payload.razorpay_payment_id ||

      !payload.razorpay_signature

    ) {

      throw new Error(
        'Payment receipt is incomplete. Contact support.'
      );

    }


    const data: any = await this.api

      .post('/payment/verify-payment', {

        razorpay_payment_id:
          payload.razorpay_payment_id,

        razorpay_order_id:
          payload.razorpay_order_id,

        razorpay_signature:
          payload.razorpay_signature

      })

      .toPromise();


    if (data?.success !== true) {

      throw new Error(

        data?.message ||

        'Payment verification failed'

      );

    }


    // VALIDATE SUBSCRIPTION ACTIVATION

    if (

      this.isSubscriptionPlanFlow() &&

      (

        data?.planType !== 'subscription' ||

        data?.subscriptionActivated !== true

      )

    ) {

      throw new Error(
        'Paid subscription activation failed. Do not pay again.'
      );

    }


    // VALIDATE FEATURED PLAN

    if (

      this.isFeaturedPlanFlow() &&

      data?.planType !== 'boost'

    ) {

      throw new Error(
        'Invalid payment plan type'
      );

    }


    console.log(
      'Backend payment verification successful'
    );

  }


  // ==========================================
  // PAY NOW
  // ==========================================

  async payNow(): Promise<void> {

    if (!this.isBrowser) return;


    // PREVENT MULTIPLE CLICKS

    if (

      this.isPaying() ||

      this.isRetryingSave() ||

      this.paymentSuccess()

    ) {

      return;

    }


    // CHECK POST DATA

    if (!this.postData) {

      const msg =
        'Post data missing. Please go back and submit again.';

      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');

      return;

    }


    // CHECK PLAN DATA

    if (

      !this.planData ||

      !this.getSelectedPlanId()

    ) {

      const msg =
        'Please select a valid plan.';

      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');

      return;

    }


    // PROTECT PREVIOUS PAYMENT

    if (

      localStorage.getItem(
        this.verifiedPaymentStorageKey
      )

    ) {

      this.paymentFailed.set(true);

      this.errorMessage.set(
        'A previous payment is pending recovery. Use Retry Save Post. Do not pay again.'
      );

      return;

    }


    // TEMPORARY FEATURED PAYMENT PROTECTION

    if (this.isFeaturedPlanFlow()) {

      const msg =
        'Featured payments are temporarily unavailable.';

      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');

      return;

    }


    // ADMIN PAID PURCHASE PROTECTION

    if (

      this.isAdminPosting &&

      this.amount > 0

    ) {

      const msg =
        'Paid purchases on behalf of another user are temporarily unavailable.';

      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');

      return;

    }


    // VALIDATE PRICE

    const rawPrice = Number(

      this.planData?.amount ??

      this.planData?.price

    );


    if (

      !Number.isFinite(rawPrice) ||

      rawPrice < 0

    ) {

      this.errorMessage.set(
        'Invalid plan amount.'
      );

      return;

    }


    // ======================================
    // FREE SUBSCRIPTION FLOW
    // ======================================

    if (this.amount === 0) {

      this.isPaying.set(true);

      this.paymentFailed.set(false);

      this.errorMessage.set('');


      try {

        await this.savePostAfterPayment({});

        await this.router.navigate([
          '/my-posts'
        ]);

      } catch (error: any) {

        const msg = this.getErrorMessage(

          error,

          'Free post save failed.'

        );

        this.paymentFailed.set(true);

        this.errorMessage.set(msg);

        this.snackbar.show(msg, 'error');

      } finally {

        this.isPaying.set(false);

      }

      return;

    }


    // ======================================
    // CHECK RAZORPAY SDK
    // ======================================

    if (!window.Razorpay) {

      const msg =
        'Razorpay SDK not loaded. Please refresh and try again.';

      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');

      return;

    }


if (!this.razorpayKey.startsWith('rzp_live_S7g9JgHJea4xYt')) {

  this.errorMessage.set(
    'Configure your Razorpay live Key ID.'
  );

  return;

}


    this.isPaying.set(true);

    this.paymentFailed.set(false);

    this.errorMessage.set('');


    try {


      // AUTHENTICATION CHECK

      const accessToken =
        await this.getAccessToken();


      if (!accessToken) {

        throw new Error(
          'Login required. Please login again.'
        );

      }


      // ==================================
      // CREATE RAZORPAY ORDER
      // ==================================

      const data: any = await this.api

        .post('/payment/create-order', {

          planId:
            this.getSelectedPlanId(),

          planType:
            this.isFeaturedPlanFlow()

              ? 'boost'

              : 'subscription'

        })

        .toPromise();


      if (

        data?.success !== true ||

        !data?.order?.id ||

        !Number.isSafeInteger(
          data?.order?.amount
        ) ||

        data.order.amount <= 0 ||

        data.order.currency !== 'INR'

      ) {

        throw new Error(

          data?.message ||

          'Failed to create Razorpay order'

        );

      }


      // PROTECT AGAINST DISPLAYED PRICE MISMATCH

      if (

        data.order.amount !==
        Math.round(this.amount * 100)

      ) {

        throw new Error(
          'Plan price has changed. Please go back and select the plan again.'
        );

      }


      console.log(
        'Razorpay order created:',
        data.order.id
      );


      // ==================================
      // RAZORPAY CHECKOUT OPTIONS
      // ==================================

      const options = {

        key:
          this.razorpayKey,

        amount:
          data.order.amount,

        currency:
          data.order.currency,

        name:
          'AMI HUB',

        description:
          this.planName,

        order_id:
          data.order.id,


        prefill: {

          name:
            this.sellerName,

          email:
            this.sellerEmail,

          contact:
            this.sellerPhone

        },


        notes: {

          post_title:
            this.postTitle,

          plan_name:
            this.planName,

          ad_type:
            this.adType

        },


        theme: {

          color:
            '#1f4bff'

        },


        modal: {

          ondismiss: () => {

            this.isPaying.set(false);

          }

        },


        // ==============================
        // PAYMENT SUCCESS HANDLER
        // ==============================

        handler: async (
          paymentResponse: any
        ) => {

          this.isPaying.set(true);

          this.errorMessage.set('');

          this.paymentFailed.set(false);


          const paymentPayload:
            VerifiedPaymentPayload = {

              razorpay_payment_id:
                paymentResponse.razorpay_payment_id,

              razorpay_order_id:
                paymentResponse.razorpay_order_id,

              razorpay_signature:
                paymentResponse.razorpay_signature

            };


          try {


            // SAVE RECEIPT BEFORE VERIFYING

            this.savePendingPaymentState(
              paymentPayload
            );


            // VERIFY PAYMENT AND ACTIVATE SUBSCRIPTION

            await this.verifyPaymentOnBackend(
              paymentPayload
            );


            // SAVE VERIFIED RECEIPT

            this.saveVerifiedPaymentState(
              paymentPayload
            );


            // SAVE THE POST

            await this.savePostAfterPayment(
              paymentPayload
            );


          } catch (error: any) {

            console.error(
              'Verification/Post save failed:',
              error
            );


            this.paymentFailed.set(true);


            const msg = this.getErrorMessage(

              error,

              'Payment requires recovery. Do not pay again.'

            );


            this.errorMessage.set(msg);

            this.snackbar.show(msg, 'error');


          } finally {

            this.isPaying.set(false);

          }

        }

      };


      // ==================================
      // OPEN RAZORPAY
      // ==================================

      const razorpayInstance =
        new window.Razorpay(options);


      razorpayInstance.on(

        'payment.failed',

        (failureResponse: any) => {

          console.error(
            'Razorpay payment failed:',
            failureResponse
          );


          // PAYMENT FAILED BEFORE VERIFICATION

          this.paymentFailed.set(false);


          const msg =

            failureResponse?.error?.description ||

            'Payment failed. Please try again.';


          this.errorMessage.set(msg);

          this.snackbar.show(msg, 'error');

          this.isPaying.set(false);

        }

      );


      razorpayInstance.open();


    } catch (error: any) {

      console.error(
        'Pay now error:',
        error
      );


      // ORDER CREATION FAILURE IS NOT POST SAVE FAILURE

      this.paymentFailed.set(false);


      const msg = this.getErrorMessage(

        error,

        'Unable to start payment.'

      );


      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');

      this.isPaying.set(false);

    }

  }


  // ==========================================
  // RETRY SAVE POST WITHOUT PAYING AGAIN
  // ==========================================

  async retrySavePost(): Promise<void> {

    if (!this.isBrowser) return;


    if (

      this.isRetryingSave() ||

      this.isPaying() ||

      this.paymentSuccess()

    ) {

      return;

    }


    if (

      !this.postData ||

      !this.planData

    ) {

      this.errorMessage.set(
        'Payment or post details are missing. Contact support.'
      );

      return;

    }


    if (this.isFeaturedPlanFlow()) {

      this.errorMessage.set(
        'Featured payment recovery requires administrator support.'
      );

      return;

    }


    if (

      this.isAdminPosting &&

      this.amount > 0

    ) {

      this.errorMessage.set(
        'Admin payment recovery requires administrator support.'
      );

      return;

    }


    const raw = localStorage.getItem(

      this.verifiedPaymentStorageKey

    );


    // ======================================
    // FREE POST RETRY
    // ======================================

    if (

      this.amount === 0 &&

      !raw

    ) {

      this.isRetryingSave.set(true);

      this.paymentFailed.set(false);

      this.errorMessage.set('');


      try {

        await this.savePostAfterPayment({});

        await this.router.navigate([
          '/my-posts'
        ]);

      } catch (error: any) {

        this.paymentFailed.set(true);

        this.errorMessage.set(

          this.getErrorMessage(

            error,

            'Free post save failed.'

          )

        );

      } finally {

        this.isRetryingSave.set(false);

      }

      return;

    }


    // ======================================
    // PAID POST RETRY
    // ======================================

    if (!raw) {

      this.errorMessage.set(
        'Payment record not found. Contact support before paying again.'
      );

      return;

    }


    this.isRetryingSave.set(true);

    this.paymentFailed.set(false);

    this.errorMessage.set('');


    try {


      const verifiedPayment =
        JSON.parse(raw);


      if (

        verifiedPayment?.planId &&

        String(verifiedPayment.planId) !==
          String(this.getSelectedPlanId())

      ) {

        throw new Error(
          'Saved payment belongs to a different plan. Contact support.'
        );

      }


      if (

        verifiedPayment?.planType &&

        verifiedPayment.planType !==
          'subscription'

      ) {

        throw new Error(
          'Saved payment belongs to a different purchase type.'
        );

      }


      const paymentPayload:
        VerifiedPaymentPayload = {

          razorpay_payment_id:
            verifiedPayment.razorpay_payment_id,

          razorpay_order_id:
            verifiedPayment.razorpay_order_id,

          razorpay_signature:
            verifiedPayment.razorpay_signature

        };


      // FIRST VERIFY PAYMENT AGAIN

      await this.verifyPaymentOnBackend(
        paymentPayload
      );


      // SAVE VERIFIED STATE

      this.saveVerifiedPaymentState(
        paymentPayload
      );


      // THEN SAVE POST

      await this.savePostAfterPayment(
        paymentPayload
      );


    } catch (error: any) {

      console.error(
        'Retry save failed:',
        error
      );


      this.paymentFailed.set(true);


      const msg = this.getErrorMessage(

        error,

        'Post save retry failed. Do not pay again.'

      );


      this.errorMessage.set(msg);

      this.snackbar.show(msg, 'error');


    } finally {

      this.isRetryingSave.set(false);

    }

  }


  // ==========================================
  // NAVIGATION
  // ==========================================

  goBackToPlans(): void {

    this.router.navigate([
      '/subscription-plan'
    ]);

  }


  goHome(): void {

    this.router.navigate(['/']);

  }


  goToMyAds(): void {

    this.router.navigate([
      '/my-posts'
    ]);

  }


  // ==========================================
  // RETRY PAYMENT
  // ==========================================

  retryPayment(): void {

    if (

      this.isPaying() ||

      this.isRetryingSave()

    ) {

      return;

    }


    if (

      localStorage.getItem(
        this.verifiedPaymentStorageKey
      )

    ) {

      void this.retrySavePost();

      return;

    }


    this.paymentFailed.set(false);

    this.errorMessage.set('');

    void this.payNow();

  }


  // ==========================================
  // FORMAT AMOUNT
  // ==========================================

  formatAmount(
    value: number
  ): string {

    return new Intl.NumberFormat(

      'en-IN',

      {

        minimumFractionDigits: 0,

        maximumFractionDigits: 2

      }

    ).format(value || 0);

  }

}