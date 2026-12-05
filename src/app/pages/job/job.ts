import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  ChangeDetectorRef,
  Component,
  OnInit
} from '@angular/core';

import {
  HttpClient
} from '@angular/common/http';

import {
  ActivatedRoute,
  Router
} from '@angular/router';

import { environment } from '../../../environments/environment';
import { SearchResults } from '../search-results/search-results';

@Component({
  selector: 'app-job',
  standalone: true,

  imports: [
    CommonModule,
    FormsModule,
    SearchResults
  ],

  templateUrl: './job.html',
  styleUrl: './job.css'
})
export class Job implements OnInit {

private readonly jobsApiUrl =
  `${environment.apiUrl}/jobs`;

  showJobList = true;
  showJobForm = false;

  jobs: any[] = [];

  selectedType = 'All';

  showApplyForm = false;
  showJobDetails = false;

  currentPage = 1;
  jobsPerPage = 3;

  selectedJob: any = null;
  selectedResume: File | null = null;

  isLoading = false;

  application = {
    name: '',
    email: '',
    phone: '',
    message: ''
  };

  jobId: string | null = null;

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {

    this.jobId =
      this.route.snapshot.paramMap.get('id');

    if (this.jobId) {

      this.showJobList = false;
      this.showJobDetails = true;

      this.loadJobDetails(this.jobId);

    } else {

      this.showJobList = true;
      this.showJobDetails = false;

      this.loadJobs();
    }
  }



 async loadJobs(): Promise<void> {

  this.isLoading = true;

  try {

    const response: any =
      await this.http
        .get<any>(this.jobsApiUrl)
        .toPromise();

    const rawJobs =
      Array.isArray(response?.data)
        ? response.data
        : [];

    this.jobs = rawJobs.map(
      (job: any) => this.mapJob(job)
    );

    console.log(
      'MONGO JOBS LOADED:',
      this.jobs
    );

    this.currentPage = 1;

  } catch (error) {

    console.error(
      'Load Mongo jobs error:',
      error
    );

    this.jobs = [];

  } finally {

    this.isLoading = false;

    this.cdr.detectChanges();

  }

}
  async loadJobDetails(
    id: string
  ): Promise<void> {

    this.isLoading = true;

    try {

     const response: any =
  await this.http
    .get<any>(
      `${this.jobsApiUrl}/${id}`
    )
    .toPromise();

      const rawJob =
        response?.data ||
        response?.post ||
        response;

      this.selectedJob =
        this.mapJob(rawJob);

    } catch (error) {

      console.error(
        'Job details error:',
        error
      );

      this.selectedJob = null;

    } finally {

      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }

 private mapJob(job: any): any {

  return {

    ...job,

    id: String(
      job?._id ||
      job?.id ||
      ''
    ),

    job_title:
      job?.job_title ||
      'Untitled Job',

    title:
      job?.job_title ||
      'Untitled Job',

    company_name:
      job?.company_name ||
      'Company',

    location:
      job?.location ||
      'Location not available',

    salary:
      job?.salary ||
      'Not specified',

    job_type:
      job?.job_type ||
      'Full Time',

    work_mode:
      job?.work_mode ||
      'Not specified',

    experience:
      job?.experience ||
      'Not specified',

    vacancies:
      job?.vacancies ??
      'Not specified',

    skills:
      job?.skills ||
      'Not specified',

    description:
      job?.description ||
      '',

    contactEmail:
      job?.contact_email ||
      '',

    contact_email:
      job?.contact_email ||
      '',

    phone:
      job?.contact_phone ||
      '',

    contact_phone:
      job?.contact_phone ||
      '',

    created_at:
      job?.createdAt ||
      job?.created_at ||
      null

  };

}

  filteredJobs(): any[] {

    if (
      this.selectedType === 'All'
    ) {
      return this.jobs;
    }

    return this.jobs.filter(
      (job: any) =>
        String(
          job?.job_type || ''
        )
          .trim()
          .toLowerCase() ===
        this.selectedType
          .trim()
          .toLowerCase()
    );
  }

  get paginatedJobs(): any[] {

    const start =
      (this.currentPage - 1) *
      this.jobsPerPage;

    const end =
      start +
      this.jobsPerPage;

    return this.filteredJobs()
      .slice(start, end);
  }

  get totalPages(): number {

    const pages =
      Math.ceil(
        this.filteredJobs().length /
        this.jobsPerPage
      );

    return pages > 0 ? pages : 1;
  }

  selectJobType(type: string): void {
    this.selectedType = type;
    this.currentPage = 1;
  }

  nextPage(): void {

    if (
      this.currentPage <
      this.totalPages
    ) {
      this.currentPage++;
    }
  }

  previousPage(): void {

    if (
      this.currentPage > 1
    ) {
      this.currentPage--;
    }
  }

  goToAddJob(): void {
    this.router.navigate(['/add-job']);
  }

  openApplyForm(job: any): void {
    this.selectedJob = job;
    this.showApplyForm = true;
  }

  openJobDetails(job: any): void {
    this.selectedJob = job;
    this.showJobDetails = true;
  }

  closeJobDetails(): void {
    this.showJobDetails = false;
    this.selectedJob = null;
  }

  submitApplication(): void {

    alert(
      'Application submitted successfully!'
    );

    this.showApplyForm = false;

    this.application = {
      name: '',
      email: '',
      phone: '',
      message: ''
    };
  }

  onResumeSelected(
    event: Event
  ): void {

    const input =
      event.target as HTMLInputElement;

    if (
      !input.files ||
      input.files.length === 0
    ) {
      return;
    }

    this.selectedResume =
      input.files[0];
  }

getWhatsAppUrl(job: any): string {

  let phone = String(
    job?.contact_phone || ''
  ).replace(/\D/g, '');

  if (phone.length === 10) {
    phone = '91' + phone;
  }

  return phone
    ? `https://wa.me/${phone}`
    : '#';

}
  getCallUrl(job: any): string {

    const phone =
      String(
        job?.phone ||
        job?.contact_phone ||
        ''
      );

    return phone
      ? `tel:${phone}`
      : '#';
  }

  trackByJobId(
    index: number,
    job: any
  ): string {

    return String(
      job?.id ||
      job?._id ||
      index
    );
  }
}