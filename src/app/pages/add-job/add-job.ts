import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  HttpClient,
  HttpHeaders
} from '@angular/common/http';

import { Router } from '@angular/router';

import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-add-job',

  standalone: true,

  imports: [
    CommonModule,
    FormsModule
  ],

  templateUrl: './add-job.html',

  styleUrl: './add-job.css'
})
export class AddJob {

  private readonly jobsApiUrl =
  `${environment.apiUrl}/jobs`;

  isSubmitting = false;

  job = {
    title: '',
    company: '',
    location: '',
    jobType: '',
    workMode: '',
    salary: '',
    experience: '',
    vacancies: '',
    skills: '',
    description: '',
    contactEmail: '',
    contactPhone: ''
  };

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  private getAuthHeaders(): HttpHeaders {

    const token =
      localStorage.getItem('token');

    return new HttpHeaders({
      Authorization:
        token ? `Bearer ${token}` : ''
    });
  }

async submitJob(): Promise<void> {

  if (this.isSubmitting) {
    return;
  }

  // CHECK LOGIN

  const token = localStorage.getItem('token');

  if (!token) {
    alert('Please login to post a job.');
    return;
  }

  // REQUIRED FIELD VALIDATION

  if (
    !this.job.title.trim() ||
    !this.job.company.trim() ||
    !this.job.location.trim() ||
    !this.job.jobType ||
    !this.job.salary.trim() ||
    !this.job.description.trim() ||
    !this.job.contactPhone.trim()
  ) {
    alert('Please fill all required job details.');
    return;
  }

  const vacancies = Number(this.job.vacancies || 1);

  if (!Number.isInteger(vacancies) || vacancies < 1) {
    alert('Please enter a valid number of vacancies.');
    return;
  }

  this.isSubmitting = true;

  // NEW JOB API PAYLOAD

  const payload = {

    job_title:
      this.job.title.trim(),

    company_name:
      this.job.company.trim(),

    location:
      this.job.location.trim(),

    job_type:
      this.job.jobType,

    work_mode:
      this.job.workMode,

    salary:
      this.job.salary.trim(),

    experience:
      this.job.experience.trim(),

    vacancies:
      vacancies,

    skills:
      this.job.skills.trim(),

    description:
      this.job.description.trim(),

    contact_email:
      this.job.contactEmail.trim(),

    contact_phone:
      this.job.contactPhone.trim()

  };

  try {

    const response = await this.http
      .post<any>(
        this.jobsApiUrl,
        payload,
        {
          headers: this.getAuthHeaders()
        }
      )
      .toPromise();

    console.log(
      'JOB CREATED:',
      response
    );

    if (!response?.success) {

      alert(
        response?.message ||
        'Job could not be added.'
      );

      return;
    }

    alert(
      'Job vacancy added successfully!'
    );

    this.resetForm();

    this.router.navigate(['/job']);

  } catch (error: any) {

    console.error(
      'Mongo job insert error:',
      error
    );

    const message =
      error?.error?.message ||
      error?.error?.error ||
      'Job could not be added.';

    alert(message);

  } finally {

    this.isSubmitting = false;

  }

}

  private resetForm(): void {

    this.job = {
      title: '',
      company: '',
      location: '',
      jobType: '',
      workMode: '',
      salary: '',
      experience: '',
      vacancies: '',
      skills: '',
      description: '',
      contactEmail: '',
      contactPhone: ''
    };
  }
}