import {
  Component,
  Inject,
  OnInit,
  PLATFORM_ID,
  ChangeDetectorRef,
  Input,
  Output,
  EventEmitter,
  ViewChild,
  ElementRef,
  NgZone,
  OnDestroy
} from '@angular/core';

import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule, isPlatformBrowser } from '@angular/common';

import { AuthService } from '../../services/auth.service';
import { SupabaseService } from '../../services/supabase.service';
import { SnackbarService } from '../../services/snackbar.service';

import { environment } from '../../../environments/environment';


@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})

export class Login implements OnInit, OnDestroy {

  userLoginMethod:
    'emailOtp' |
    'mobileOtp' |
    'username' |
    'admin' = 'mobileOtp';

  mobile = '';
  email = '';
  password = '';
  newPassword = '';
  otp = '';

otpSent = false;
isSendingOtp = false;
isVerifyingOtp = false;
showPasswordSet = false;

resendCountdown = 0;

private mobileOtpTimer:
  ReturnType<typeof setInterval> | undefined;

private resendAvailableAt = 0;

  adminUsername = '';
  adminPassword = '';

  countdown = 0;
  timer: any;

  showPassword = false;
  showNewPassword = false;
  showAdminPassword = false;

  @Input() modalMode = false;

  @Output() loginSuccess = new EventEmitter<any>();

  @Output() closeModal = new EventEmitter<void>();

  private isBrowser = false;
  private redirectTo = '/';

  showRightAd = true;
  showLeftAd = true;

  private googleButtonTimer:
    ReturnType<typeof setTimeout> | undefined;

  private destroyed = false;

  private googleSigningIn = false;


  // ==========================================
  // CONSTRUCTOR
  // ==========================================

  constructor(
    private router: Router,
    private authService: AuthService,
    private supabaseService: SupabaseService,
    private snackbar: SnackbarService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone,

    @Inject(PLATFORM_ID)
    private platformId: Object
  ) {

    this.isBrowser = isPlatformBrowser(
      this.platformId
    );

  }


  // ==========================================
  // INITIALIZATION
  // ==========================================

  ngOnInit() {

    const nav = this.router.getCurrentNavigation();

    this.redirectTo =
      nav?.extras?.state?.['redirectTo'] || '/';

    if (!this.isBrowser) return;

    // REMOVE OLD SUPABASE GOOGLE LOGIN FLAGS

    localStorage.removeItem('googleLoginPending');

    localStorage.removeItem('redirectToAfterLogin');

  }


  // ==========================================
  // GOOGLE LOGIN BUTTON
  // ==========================================

  @ViewChild('googleButton')
  set googleButton(
    element: ElementRef<HTMLElement> | undefined
  ) {

    clearTimeout(this.googleButtonTimer);

    if (
      !element ||
      !this.isBrowser ||
      this.destroyed
    ) {
      return;
    }

    this.renderGoogleButton(
      element.nativeElement
    );

  }


  // ==========================================
  // GOOGLE IDENTITY SERVICES
  // ==========================================

  private renderGoogleButton(
    element: HTMLElement,
    attempt = 0
  ) {

    if (this.destroyed) return;

    const google = (window as any).google;

    // WAIT FOR GOOGLE SCRIPT

    if (!google?.accounts?.id) {

      if (attempt >= 50) {

        this.zone.run(() => {

          this.showAlert(
            'Google Sign-In could not load. Please refresh.',
            'error'
          );

        });

        return;

      }

      this.googleButtonTimer = setTimeout(() => {

        this.renderGoogleButton(
          element,
          attempt + 1
        );

      }, 200);

      return;

    }


    // INITIALIZE GOOGLE AUTHENTICATION

    google.accounts.id.initialize({

      client_id: environment.googleClientId,

      ux_mode: 'popup',

      callback: (
        response: { credential?: string }
      ) => {

        if (!this.destroyed) {

          this.zone.run(() => {

            this.handleGoogleCredential(
              response
            );

          });

        }

      }

    });


    // RENDER OFFICIAL GOOGLE LOGIN BUTTON

    element.replaceChildren();

    google.accounts.id.renderButton(

      element,

      {

        theme: 'outline',

        size: 'large',

        text: 'continue_with',

        shape: 'rectangular',

        width: Math.min(
          320,
          Math.max(
            200,
            element.clientWidth || 280
          )
        )

      }

    );

  }


  // ==========================================
  // GOOGLE LOGIN BACKEND CONNECTION
  // ==========================================

  private handleGoogleCredential(
    response: { credential?: string }
  ) {

    if (
      this.destroyed ||
      this.userLoginMethod === 'admin' ||
      this.googleSigningIn
    ) {
      return;
    }


    if (!response.credential) {

      this.showAlert(
        'Google did not return a credential',
        'error'
      );

      return;

    }


    this.googleSigningIn = true;


    // SEND GOOGLE ID TOKEN TO NODE BACKEND

    this.authService
      .googleLogin(response.credential)
      .subscribe({

        next: (res: any) => {

          this.googleSigningIn = false;

          if (this.destroyed) return;


          // VALIDATE BACKEND RESPONSE

          if (
            !res?.success ||
            !res.token ||
            !res.user?._id
          ) {

            this.showAlert(
              'Invalid Google login response',
              'error'
            );

            return;

          }


          // SAVE MONGODB USER AND JWT TOKEN

          this.storeUserSession(res);


          // NOTIFY OTHER COMPONENTS

          window.dispatchEvent(
            new Event('userLoggedIn')
          );


          // SUCCESS MESSAGE

          this.showAlert(

            res.message ||
            'Google Login Successful',

            'success'

          );


          // LOGIN POPUP

          if (this.modalMode) {

            this.loginSuccess.emit(
              res.user
            );

            return;

          }


          // REDIRECT AFTER LOGIN

          void this.redirectAfterLogin(
            res.user
          );

        },


        error: (err: any) => {

          this.googleSigningIn = false;

          if (!this.destroyed) {

            this.showAlert(

              err.error?.message ||
              'Google login failed',

              'error'

            );

          }

        }

      });

  }


  // ==========================================
  // COMPONENT CLEANUP
  // ==========================================
ngOnDestroy() {

  this.destroyed = true;

  clearTimeout(
    this.googleButtonTimer
  );

  clearInterval(
    this.timer
  );

  this.stopMobileOtpTimer();

}
  


  // ==========================================
  // SELECT LOGIN METHOD
  // ==========================================

selectUserLogin(

  method:
    'emailOtp' |
    'mobileOtp' |
    'username' |
    'admin'

) {

  if (
    this.isSendingOtp ||
    this.isVerifyingOtp
  ) {
    return;
  }

  this.userLoginMethod = method;

  this.resetFields();

}


  // ==========================================
  // RESET LOGIN FIELDS
  // ==========================================

resetFields() {

  this.mobile = '';
  this.email = '';
  this.password = '';
  this.newPassword = '';
  this.otp = '';

  this.otpSent = false;

  this.isSendingOtp = false;
  this.isVerifyingOtp = false;

  this.showPasswordSet = false;

  this.adminUsername = '';
  this.adminPassword = '';

  this.showPassword = false;
  this.showNewPassword = false;
  this.showAdminPassword = false;

  clearInterval(this.timer);

  this.stopMobileOtpTimer();

}


  // ==========================================
  // CLOSE PROMOTIONAL ADS
  // ==========================================

  closeAd(type: 'left' | 'right') {

    if (type === 'left') {

      this.showLeftAd = false;

    } else {

      this.showRightAd = false;

    }

  }


  // ==========================================
  // SNACKBAR
  // ==========================================

  private showAlert(

    message: string,

    type:
      'success' |
      'error' |
      'info' = 'info'

  ) {

    this.snackbar.show(
      message,
      type
    );

  }


  // ==========================================
  // PASSWORD VISIBILITY
  // ==========================================

  togglePassword() {

    this.showPassword =
      !this.showPassword;

  }


  toggleNewPassword() {

    this.showNewPassword =
      !this.showNewPassword;

  }


  toggleAdminPassword() {

    this.showAdminPassword =
      !this.showAdminPassword;

  }


  // ==========================================
  // STORE USER SESSION
  // ==========================================

  private storeUserSession(response: any) {

    if (!this.isBrowser) return;

    this.authService.saveSession(
      response
    );

  }


  // ==========================================
  // NORMALIZE REDIRECT ROUTE
  // ==========================================

  private normalizeTargetRoute(
    route: string
  ): string {

    if (!route || route === '/') {

      return '/';

    }

    return route.startsWith('/')
      ? route
      : `/${route}`;

  }


  // ==========================================
  // REDIRECT AFTER LOGIN
  // ==========================================

  private async redirectAfterLogin(
    user: any
  ) {

    const onboardingDone =

      user.isOnboardingCompleted === true ||

      user.isonboardingcompleted === true;


    // NEW USER ACCOUNT SETUP

    if (!onboardingDone) {

      localStorage.removeItem(
        'redirectToAfterLogin'
      );

      await this.router.navigate([
        '/account-setup'
      ]);

      return;

    }


    // EXISTING USER REDIRECT

    const target =
      this.normalizeTargetRoute(
        this.redirectTo
      );

    localStorage.removeItem(
      'redirectToAfterLogin'
    );

    await this.router.navigate([
      target
    ]);

  }


  // ==========================================
  // EMAIL VALIDATION
  // ==========================================

  private isEmail(value: string): boolean {

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      .test(value);

  }


  // ==========================================
  // LEGACY USER LOOKUP
  // ==========================================

  private async getUserForPasswordLogin(
    identifier: string
  ) {

    const cleaned = identifier.trim();

    if (!cleaned) {

      return {

        data: null,

        error: 'Empty identifier'

      };

    }


    if (this.isEmail(cleaned)) {

      const { data, error } =
        await this.supabaseService
          .getUserByEmail(cleaned);

      return { data, error };

    }


    const { data, error } =
      await this.supabaseService
        .getUserByUsername(cleaned);

    return { data, error };

  }


  // ==========================================
  // EMAIL / PASSWORD LOGIN
  // ==========================================

  async loginWithEmailPassword() {

    const identifier =

      this.email.trim() ||

      this.mobile.trim();

    const password =
      this.password.trim();


    if (!identifier || !password) {

      this.showAlert(

        'Enter email/username and password',

        'error'

      );

      return;

    }


    this.authService.login({

      identifier,

      password

    }).subscribe({


      next: (res: any) => {

        const responseData =
          res.data || res;


        this.storeUserSession(
          responseData
        );


        window.dispatchEvent(
          new Event('userLoggedIn')
        );


        this.showAlert(

          'Login Successful',

          'success'

        );


        if (this.modalMode) {

          this.loginSuccess.emit(
            responseData.user
          );

          return;

        }


        this.redirectAfterLogin(
          responseData.user
        );

      },


      error: (err: any) => {

        console.error(
          'LOGIN ERROR',
          err
        );

        this.showAlert(

          err.error?.message ||
          'Login failed',

          'error'

        );

      }

    });

  }


 // ==========================================
// SEND MOBILE OTP - 2FACTOR
// ==========================================

sendMobileOtp(): void {

  if (
    this.destroyed ||
    this.isSendingOtp ||
    this.isVerifyingOtp ||
    this.resendCountdown > 0
  ) {
    return;
  }

  const phone = this.mobile.trim();

  if (!/^[6-9]\d{9}$/.test(phone)) {

    this.showAlert(
      'Enter valid 10 digit mobile number',
      'error'
    );

    return;
  }

  this.isSendingOtp = true;

  this.authService
    .sendOtp(phone)
    .subscribe({

      next: (res: any) => {

        if (this.destroyed) return;

        this.isSendingOtp = false;

        if (!res?.success) {

          this.showAlert(
            res?.message || 'Unable to send OTP',
            'error'
          );

          this.cdr.detectChanges();
          return;
        }

        this.otpSent = true;
        this.otp = '';

        this.startMobileOtpTimer(
          Number(res.resendAfter) || 60
        );

        this.showAlert(
          'OTP sent successfully to your mobile',
          'success'
        );

        this.cdr.detectChanges();

      },

      error: (err: any) => {

        if (this.destroyed) return;

        this.isSendingOtp = false;

        if (err.status === 429) {

          const retryAfter = Number(
            err.headers?.get('Retry-After')
          );

          this.startMobileOtpTimer(
            retryAfter > 0 ? retryAfter : 60
          );

        }

        this.showAlert(
          err.error?.message ||
          'OTP sending failed. Please try again.',
          'error'
        );

        this.cdr.detectChanges();

      }

    });

}

// ==========================================
// VERIFY MOBILE OTP - 2FACTOR
// ==========================================

verifyMobileOtp(): void {

  if (
    this.destroyed ||
    !this.otpSent ||
    this.isSendingOtp ||
    this.isVerifyingOtp
  ) {
    return;
  }

  const phone = this.mobile.trim();
  const otpCode = this.otp.trim();

  if (!/^[6-9]\d{9}$/.test(phone)) {

    this.showAlert(
      'Invalid mobile number',
      'error'
    );

    return;
  }

  if (!/^\d{6}$/.test(otpCode)) {

    this.showAlert(
      'Enter a valid 6 digit OTP',
      'error'
    );

    return;
  }

  this.isVerifyingOtp = true;

  this.authService
    .verifyOtp(phone, otpCode)
    .subscribe({

      next: (res: any) => {

        if (this.destroyed) return;

        if (
          !res?.success ||
          !res.token ||
          !res.user?._id
        ) {

          this.isVerifyingOtp = false;

          this.showAlert(
            res?.message ||
            'Invalid login response',
            'error'
          );

          this.cdr.detectChanges();
          return;

        }

        // SAVE JWT AND USER DETAILS

        this.storeUserSession(res);

        this.stopMobileOtpTimer();

        this.otp = '';
        this.otpSent = false;

        window.dispatchEvent(
          new Event('userLoggedIn')
        );

        this.showAlert(
          'Mobile verified successfully',
          'success'
        );

        // LOGIN POPUP

        if (this.modalMode) {

          this.isVerifyingOtp = false;

          this.loginSuccess.emit(
            res.user
          );

          return;

        }

        // NORMAL LOGIN / ACCOUNT SETUP

        void this.redirectAfterLogin(
          res.user
        ).finally(() => {

          this.isVerifyingOtp = false;

          if (!this.destroyed) {
            this.cdr.detectChanges();
          }

        });

      },

      error: (err: any) => {

        if (this.destroyed) return;

        this.isVerifyingOtp = false;

        this.showAlert(
          err.error?.message ||
          'Invalid or expired OTP',
          'error'
        );

        this.cdr.detectChanges();

      }

    });

}


  // ==========================================
  // ADMIN LOGIN
  // ==========================================

  async loginAdmin() {

    if (
      !this.adminUsername ||
      !this.adminPassword
    ) {

      this.showAlert(
        'Enter admin username and password'
      );

      return;

    }


    try {


      const response = await fetch(

        `${environment.apiUrl}/auth/admin-login`,

        {

          method: 'POST',

          headers: {

            'Content-Type': 'application/json'

          },

          body: JSON.stringify({

            username: this.adminUsername.trim(),

            password: this.adminPassword

          })

        }

      );


      const result = await response.json();


      if (!response.ok) {

        this.showAlert(

          result.message ||
          'Login Failed'

        );

        return;

      }


      localStorage.setItem(

        'adminToken',

        result.data.token

      );


      localStorage.setItem(

        'adminUser',

        JSON.stringify(
          result.data.admin
        )

      );


      this.showAlert(

        'Admin Login Successful',

        'success'

      );


      setTimeout(() => {

        this.router.navigate([
          '/admin/dashboard'
        ]);

      }, 1000);


    } catch (err) {


      this.showAlert(
        'Server Error'
      );

      console.error(err);


    }

  }
// ==========================================
// MOBILE OTP RESEND COUNTDOWN
// ==========================================

private startMobileOtpTimer(
  seconds: number = 60
): void {

  this.stopMobileOtpTimer();

  this.resendAvailableAt =
    Date.now() + seconds * 1000;

  this.resendCountdown = seconds;

  this.mobileOtpTimer = setInterval(() => {

    this.resendCountdown = Math.max(
      0,
      Math.ceil(
        (this.resendAvailableAt - Date.now()) / 1000
      )
    );

    if (this.resendCountdown === 0) {
      this.stopMobileOtpTimer();
    }

    if (!this.destroyed) {
      this.cdr.detectChanges();
    }

  }, 1000);

}


// ==========================================
// STOP MOBILE OTP TIMER
// ==========================================

private stopMobileOtpTimer(): void {

  clearInterval(this.mobileOtpTimer);

  this.mobileOtpTimer = undefined;

  this.resendCountdown = 0;

  this.resendAvailableAt = 0;

}


// ==========================================
// CHANGE MOBILE NUMBER
// ==========================================

changeMobileNumber(): void {

  if (
    this.isSendingOtp ||
    this.isVerifyingOtp
  ) {
    return;
  }

  this.mobile = '';
  this.otp = '';
  this.otpSent = false;

  this.stopMobileOtpTimer();

}


// ==========================================
// FORMAT COUNTDOWN
// ==========================================

get formattedCountdown(): string {

  const minutes = Math.floor(
    this.resendCountdown / 60
  );

  const seconds =
    this.resendCountdown % 60;

  return (
    String(minutes).padStart(2, '0') +
    ':' +
    String(seconds).padStart(2, '0')
  );

}

  // ==========================================
  // LEGACY EMAIL OTP
  // ==========================================

  async sendOtp() {

    if (!this.email) {

      this.showAlert('Enter email');

      return;

    }


    const { data, error } =

      await this.supabaseService
        .getUserByEmail(
          this.email.trim()
        );


    if (error || !data) {

      this.showAlert(
        'Email not found'
      );

      return;

    }


    const generatedOtp =

      Math.floor(
        100000 + Math.random() * 900000
      ).toString();


    const expiry =

      Date.now() + 5 * 60 * 1000;


    await this.supabaseService
      .updateUserOtpByEmail(

        this.email.trim(),

        generatedOtp,

        expiry

      );


    this.showAlert(
      'OTP sent! Check console for testing'
    );


    this.otpSent = true;

    this.startTimer();

  }


  // ==========================================
  // LEGACY EMAIL OTP VERIFICATION
  // ==========================================

  async verifyOtp() {

    if (!this.otp) {

      this.showAlert('Enter OTP');

      return;

    }


    const { data, error } =

      await this.supabaseService
        .getUserByEmail(
          this.email.trim()
        );


    if (error || !data) {

      this.showAlert(
        'Email not found'
      );

      return;

    }


    const now = Date.now();


    if (data.otp !== this.otp.trim()) {

      this.showAlert(
        'Invalid OTP'
      );

      return;

    }


    if (now > Number(data.otp_expired)) {

      this.showAlert(
        'OTP expired'
      );

      return;

    }


    this.showPasswordSet = true;

  }


  // ==========================================
  // LEGACY PASSWORD SETUP
  // ==========================================

  async setPassword() {

    if (!this.newPassword) {

      this.showAlert(
        'Enter new password'
      );

      return;

    }


    const email =

      this.email.trim().toLowerCase();


    const password =

      this.newPassword.trim();


    const { error: signUpError } =

      await this.supabaseService
        .supabase.auth.signUp({

          email,

          password

        });


    if (

      signUpError &&

      !signUpError.message
        .toLowerCase()
        .includes('already registered')

    ) {

      this.showAlert(
        signUpError.message
      );

      return;

    }


    await this.supabaseService
      .updateUserPasswordByEmail(

        email,

        password

      );


    this.showAlert(

      'Password set! You can now login using email/password.'

    );


    this.password = this.newPassword;

    this.showPasswordSet = false;

    this.userLoginMethod = 'username';

    this.showNewPassword = false;

    this.showPassword = false;

  }


  // ==========================================
  // OTP TIMER
  // ==========================================

  startTimer() {

    this.countdown = 30;


    this.timer = setInterval(() => {


      if (this.countdown > 0) {

        this.countdown--;

      } else {

        clearInterval(
          this.timer
        );

      }


    }, 1000);

  }

}