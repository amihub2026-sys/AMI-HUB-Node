import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private apiUrl = `${environment.apiUrl}/auth`;

  constructor(
    private http: HttpClient
  ) {}

  // ==========================================
  // EMAIL / USERNAME / PASSWORD LOGIN
  // ==========================================

  login(data: any) {

    return this.http.post(
      `${this.apiUrl}/login`,
      {
        identifier: data.identifier,
        password: data.password
      }
    );

  }


  // ==========================================
  // USER REGISTRATION
  // ==========================================

  register(data: any) {

    return this.http.post(
      `${this.apiUrl}/register`,
      data
    );

  }


  // ==========================================
  // GOOGLE LOGIN - NEW
  // ==========================================

  googleLogin(idToken: string) {

    return this.http.post(
      `${this.apiUrl}/google-login`,
      {
        idToken: idToken
      }
    );

  }


  // ==========================================
  // MOBILE OTP SEND
  // ==========================================

  sendOtp(mobile: string) {

    return this.http.post(
      `${this.apiUrl}/send-otp`,
      {
        mobile
      }
    );

  }


  // ==========================================
  // MOBILE OTP VERIFY
  // ==========================================

  verifyOtp(
    mobile: string,
    otp: string
  ) {

    return this.http.post(
      `${this.apiUrl}/verify-otp`,
      {
        mobile,
        otp
      }
    );

  }


  // ==========================================
  // SAVE USER SESSION
  // ==========================================

  saveSession(response: any) {

    const token = response.token;
    const user = response.user;

    if (token) {

      localStorage.setItem(
        'token',
        token
      );

      localStorage.setItem(
        'userToken',
        token
      );

    }

    if (user) {

      localStorage.setItem(
        'user',
        JSON.stringify(user)
      );

      localStorage.setItem(
        'userId',
        user._id
      );

      localStorage.setItem(
        'userName',
        user.fullName || ''
      );

      localStorage.setItem(
        'userEmail',
        user.email || ''
      );

      localStorage.setItem(
        'userTypeId',
        String(user.usertypeid || '')
      );

    }

  }


  // ==========================================
  // LOGOUT
  // ==========================================

  logout() {

    localStorage.removeItem('token');
    localStorage.removeItem('userToken');
    localStorage.removeItem('user');
    localStorage.removeItem('userId');
    localStorage.removeItem('userName');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userTypeId');

  }


  // ==========================================
  // GET TOKEN
  // ==========================================

  getToken() {

    return localStorage.getItem('token');

  }


  // ==========================================
  // CHECK LOGIN
  // ==========================================

  isLoggedIn() {

    return !!this.getToken();

  }

}