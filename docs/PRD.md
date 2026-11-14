# WORKFORCE OS
## Product Requirements Document (PRD)

**Version:** 1.0  
**Status:** Initial Product Specification  
**Product Type:** Workforce Management & Business Operations Platform  
**Initial Client:** Solution Maxi  
**Target Users:** 30–100 employees  
**Target Branches:** 2–5  
**Development Tool:** Claude Code

---

# 1. PRODUCT OVERVIEW

## 1.1 Product Vision

Workforce OS is a comprehensive, modular Workforce Management and Business Operations platform designed to manage employees, attendance, working hours, overtime, schedules, leave requests, operational tasks, and workforce analytics.

The platform will initially be deployed for Solution Maxi, with an architecture designed to support multiple companies and future SaaS commercialization.

The system must provide centralized management across multiple branches through Web, Mobile, and Desktop-compatible interfaces.

## 1.2 Primary Objectives

1. Automate employee attendance tracking.
2. Calculate actual working hours accurately.
3. Calculate overtime and manage its approval.
4. Manage multiple branches and departments.
5. Centralize employee information.
6. Manage shifts, absences, and leave requests.
7. Improve operational visibility and accountability.
8. Generate detailed workforce reports.
9. Integrate with attendance devices.
10. Support future CCTV security integration.
11. Introduce AI-powered reporting and assistance.
12. Provide a scalable foundation for future business operations.

## 1.3 Target Scale

- 30–100 employees initially.
- 2–5 branches.
- Multiple departments per branch.
- Multiple administrators and managers.
- Centralized database.
- Future multi-company support.

---

# 2. PLATFORM ARCHITECTURE

The platform consists of:

1. Web Dashboard: Primary management interface.
2. Mobile Application: Employee self-service and attendance.
3. Desktop Application: Installable management interface.
4. Backend API: Central business logic.
5. PostgreSQL Database: Central data storage.
6. Attendance Integration Layer: RFID, QR, PIN and kiosk devices.
7. Notification Service.
8. Reporting Engine.
9. Future AI Assistant.
10. Future Security and CCTV Integration.

All interfaces must use the same backend and central database.

---

# 3. USER ROLES AND PERMISSIONS

The platform must implement Role-Based Access Control (RBAC).

## 3.1 Super Administrator

- Full platform access.
- Organization configuration.
- Branch management.
- User and role management.
- Global reports.
- Security configuration.
- System integrations.
- Audit logs.

## 3.2 Company Administrator

- Manage company employees.
- Manage branches.
- View company-wide attendance.
- Approve designated requests.
- View reports.
- Manage schedules and policies.

## 3.3 Branch Manager

- Access assigned branch only.
- View branch employees.
- Manage attendance corrections.
- Assign shifts.
- Review overtime requests.
- Approve designated leave requests.
- View branch reports.

## 3.4 HR Manager

- Manage employee profiles.
- Manage employee documents.
- Manage leave requests.
- Manage absences.
- Review attendance.
- Manage employee lifecycle.

## 3.5 Accountant

- View authorized payroll information.
- View approved overtime.
- View bonuses and deductions.
- Generate payroll reports.
- Export financial data.

## 3.6 Employee

- View personal profile.
- Check in and check out.
- View attendance history.
- View working hours.
- View overtime records.
- Request leave.
- View leave balance.
- Receive notifications.
- View assigned tasks.
- Request attendance corrections.

Users may have multiple roles, but permissions must remain explicitly controlled.

---

# 4. ORGANIZATION MANAGEMENT

## 4.1 Organizations

The data model must support multiple organizations in the future.

Each organization has:

- Organization ID.
- Name.
- Logo.
- Contact information.
- Configuration.
- Working policies.
- Timezone.
- Language preferences.

## 4.2 Branches

Each branch contains:

- Branch ID.
- Name.
- Address.
- Manager.
- Departments.
- Employees.
- Attendance devices.
- Work schedules.
- Reports.

## 4.3 Departments

Examples:

- Administration.
- Sales.
- Marketing.
- Warehouse.
- Technical Support.
- Accounting.
- Management.

Each department must support employees, supervisors, and department-specific reporting.

---

# 5. EMPLOYEE MANAGEMENT

## 5.1 Employee Profiles

Each employee must have:

- Unique Employee ID.
- Full name.
- Profile picture.
- Phone number.
- Email.
- Address, if required.
- Branch.
- Department.
- Job title.
- Employment type.
- Contract information.
- Start date.
- Salary information (restricted access).
- Work schedule.
- Employee status.
- Emergency contact, if required.
- Documents and attachments.

## 5.2 Employee Operations

- Create employee.
- Edit employee.
- Transfer between branches.
- Change department.
- Change job title.
- Change employment status.
- Suspend account.
- Terminate employment.
- View attendance history.
- View leave history.
- View overtime history.
- Export employee profile.

Employee records must not be permanently deleted through ordinary administrative actions.

Historical records must remain consistent.

---

# 6. ATTENDANCE MANAGEMENT

This is a core module and must receive the highest development priority.

## 6.1 Attendance Methods

The system should support:

- RFID cards.
- Personal PIN.
- QR Code.
- Shared attendance kiosk.
- Authorized mobile check-in.

The initial recommended method is RFID + PIN or a shared kiosk.

All attendance methods must use a common attendance event processing service.

## 6.2 Check-in / Check-out

Each attendance event must contain:

- Event ID.
- Employee ID.
- Organization ID.
- Branch ID.
- Event type.
- Timestamp.
- Device ID.
- Registration method.
- Event source.
- Synchronization status.

Supported events:

- Check-in.
- Check-out.
- Break start.
- Break end.
- Temporary exit.
- Return.

## 6.3 Attendance Calculations

The system must calculate:

- Total presence duration.
- Net working duration.
- Break duration.
- Late arrival.
- Early departure.
- Missing check-in.
- Missing check-out.
- Absence.
- Overtime candidate.
- Approved overtime.

Calculations must use assigned schedules, breaks, approved exceptions, and applicable working policies.

## 6.4 Attendance Corrections

Employees can submit correction requests.

Managers can:

- Review requests.
- Approve requests.
- Reject requests.
- Provide explanations.

All corrections must preserve the original event and create an auditable adjustment record.

## 6.5 Attendance Reports

- Daily attendance.
- Weekly attendance.
- Monthly attendance.
- Employee attendance.
- Department attendance.
- Branch attendance.
- Late arrivals.
- Absences.
- Missing records.
- Total working hours.

---

# 7. SHIFT MANAGEMENT

The system must support flexible scheduling.

## 7.1 Shift Types

- Morning shift.
- Evening shift.
- Full-day shift.
- Part-time shift.
- Custom shift.
- Overnight shift.

## 7.2 Shift Configuration

Each shift must contain:

- Start time.
- End time.
- Break duration.
- Working days.
- Grace period.
- Assigned branch.
- Assigned department.
- Overtime eligibility.
- Effective dates.

## 7.3 Shift Operations

- Create shifts.
- Edit shifts.
- Assign shifts.
- Assign shifts to multiple employees.
- Change employee schedules.
- Approve shift exchanges.
- View shift calendar.
- Compare planned and actual attendance.

Overnight shifts and shifts crossing midnight must be handled correctly.

---

# 8. OVERTIME MANAGEMENT

## 8.1 Overtime Calculation

The system must distinguish between:

- Calculated overtime candidates.
- Requested overtime.
- Approved overtime.
- Rejected overtime.
- Paid overtime.

## 8.2 Overtime Workflow

1. Employee or manager initiates an overtime request.
2. System validates the assigned schedule.
3. Branch manager reviews the request.
4. Authorized manager approves or rejects it.
5. Approved overtime is recorded.
6. Accountant can access approved overtime records.

## 8.3 Overtime Reports

- Daily overtime.
- Monthly overtime.
- Employee overtime.
- Department overtime.
- Branch overtime.
- Approved versus pending overtime.
- Estimated overtime costs.

Overtime pay calculations must be configurable according to applicable contracts and Algerian labor regulations.

---

# 9. LEAVE AND ABSENCE MANAGEMENT

## 9.1 Leave Types

- Annual leave.
- Sick leave.
- Exceptional leave.
- Unpaid leave.
- Other configurable leave types.

## 9.2 Employee Operations

- Submit leave request.
- Select dates.
- Provide reason.
- Attach supporting documents where required.
- View request status.
- View remaining leave balance.

## 9.3 Manager Operations

- Approve request.
- Reject request.
- Request clarification.
- Add comments.
- View department leave calendar.

## 9.4 Absence Management

The system must support:

- Authorized absence.
- Unauthorized absence.
- Late arrival.
- Early departure.
- Missing attendance.
- Corrected attendance.

Absence classifications must be configurable.

---

# 10. DASHBOARD AND ANALYTICS

The main dashboard must provide a centralized overview.

## 10.1 Main KPIs

- Total employees.
- Active employees.
- Employees present today.
- Employees absent today.
- Late arrivals.
- Employees currently on break.
- Employees with missing check-out.
- Total working hours.
- Total overtime.
- Pending leave requests.
- Pending overtime approvals.

## 10.2 Branch Comparison

Display:

- Attendance by branch.
- Absence rate.
- Late arrival statistics.
- Working hours.
- Overtime distribution.

## 10.3 Dashboard Filters

- Date range.
- Branch.
- Department.
- Employee.
- Employment status.

## 10.4 Visualizations

- Attendance charts.
- Working hours trends.
- Overtime charts.
- Branch comparison charts.
- Monthly statistics.

---

# 11. NOTIFICATIONS

The system must support:

- Late arrival alerts.
- Missing check-out alerts.
- Unexpected absence alerts.
- New leave requests.
- Overtime approval requests.
- Request approval or rejection.
- Upcoming contract expiration.
- Important document expiration.
- Attendance device offline.
- Attendance synchronization failures.

Notifications must support role-based recipients.

Channels:

- In-app notifications.
- Email integration (future).
- Push notifications (future).

---

# 12. AUDIT AND SECURITY MANAGEMENT

Security must be part of the initial architecture.

## 12.1 Audit Logs

Record:

- User ID.
- Action.
- Affected entity.
- Timestamp.
- Previous values when relevant.
- New values when relevant.
- Source or device.
- Reason for sensitive changes.

Sensitive operations include:

- Attendance corrections.
- Salary changes.
- Permission changes.
- Employee status changes.
- Approvals.
- Rejections.
- Configuration changes.

## 12.2 Security Requirements

- Secure authentication.
- Role-based permissions.
- Branch-level data restrictions.
- Password hashing.
- Secure session management.
- Optional MFA for administrators.
- Input validation.
- API authorization.
- Rate limiting.
- Protected file storage.
- Encrypted connections.
- Database backups.
- Backup restoration procedures.

## 12.3 Privacy

- Collect only necessary employee information.
- Define retention periods.
- Restrict access to employee records.
- Provide employee information notices.
- Support applicable data access and correction rights.
- Avoid unnecessary employee surveillance.
- Do not use facial recognition for attendance in the MVP.
- Do not automatically penalize employees based on algorithmic predictions.

The system must undergo legal review for Algerian personal data protection and workplace surveillance requirements before deployment.

---

# 13. REPORTING AND EXPORTS

Reports must support:

- PDF export.
- Excel export.
- CSV export.

Required reports:

1. Daily attendance report.
2. Monthly attendance report.
3. Employee working hours report.
4. Overtime report.
5. Absence report.
6. Late arrival report.
7. Leave report.
8. Branch comparison report.
9. Department report.
10. Employee history report.

Reports must respect the permissions of the requesting user.

---

# 14. TASK AND PERFORMANCE MANAGEMENT (POST-MVP)

Future functionality:

## 14.1 Task Management

- Create tasks.
- Assign employees.
- Set deadlines.
- Set priorities.
- Track task status.
- Attach documents.
- Record completion.
- Review delayed tasks.

## 14.2 Performance Analytics

- Task completion rate.
- Operational targets.
- Department performance.
- Employee activity reports.
- Historical comparisons.

Performance evaluation must use transparent, relevant, and reviewable criteria.

Attendance time must not be treated as a direct measure of employee productivity.

---

# 15. PAYROLL MANAGEMENT (POST-MVP)

Future payroll module:

- Base salary.
- Approved overtime.
- Bonuses.
- Authorized deductions.
- Advances.
- Absence-related adjustments.
- Monthly payroll summaries.
- Employee payslips.
- Payroll history.
- Accounting exports.

Payroll calculations must be configurable and reviewed against Algerian legal requirements.

The MVP must preserve the data needed for future payroll integration without implementing an incomplete payroll engine.

---

# 16. CCTV AND SECURITY INTEGRATION (FUTURE PHASE)

CCTV integration must be designed as a separate security subsystem.

Potential capabilities:

- Camera inventory.
- Camera status.
- NVR status.
- Authorized security monitoring.
- Recording event references.
- Security incident management.
- Camera offline alerts.
- Authorized access to recordings.
- Retention management.

Integration options may include compatible NVR systems and supported device APIs.

Important restrictions:

- CCTV must not be the primary attendance calculation mechanism.
- No automatic facial recognition in the MVP.
- No continuous behavioral surveillance.
- No automated employee disciplinary decisions.
- Access to recordings must be restricted and audited.
- Recording access, remote connectivity, retention, and deployment must undergo legal and security review.

The CCTV subsystem must remain separate from employee attendance data.

---

# 17. AI ASSISTANT (FUTURE PHASE)

The platform should eventually include an AI assistant for authorized administrators.

Example queries:

- Who had the most late arrivals this month?
- How many overtime hours were approved?
- Compare attendance between branches.
- Generate a weekly workforce report.
- Show pending approvals.
- Identify missing attendance records.
- Summarize monthly workforce activity.

AI capabilities:

- Natural language querying.
- Automated report generation.
- Attendance anomaly detection.
- Data inconsistency detection.
- Historical trend analysis.
- Operational recommendations.

AI must use permission-filtered data.

It must not independently approve leave, modify attendance, change salaries, or impose disciplinary actions.

---

# 18. SOLUTION MAXI BUSINESS OPERATIONS (FUTURE PHASE)

The architecture should support future integration with Solution Maxi operations.

Potential modules:

## Warehouse

- Stock receiving.
- Inventory handling.
- Product preparation.
- Dispatch.
- Stock counting.
- Assigned warehouse tasks.

## Sales

- Orders.
- Sales activity.
- Customer follow-up.
- Sales targets.
- Sales reporting.

## Technical Department

- Equipment testing.
- Repair assignments.
- Quality checks.
- Maintenance records.

## Marketing

- Content production.
- Campaign assignments.
- Publishing schedules.
- Marketing task tracking.

These integrations must be developed as separate modules rather than mixed into the initial HR core.

---

# 19. DATABASE REQUIREMENTS

Use PostgreSQL.

Required initial entities:

- organizations
- branches
- departments
- employees
- users
- roles
- permissions
- user_roles
- employee_roles
- shifts
- shift_assignments
- attendance_devices
- attendance_events
- attendance_sessions
- break_events
- attendance_adjustments
- leave_types
- leave_requests
- leave_balances
- overtime_requests
- holidays
- notifications
- audit_logs

Additional requirements:

- UUID primary keys.
- Foreign key constraints.
- Database indexes.
- Created_at and updated_at timestamps.
- Organization-level data isolation.
- Branch-level authorization.
- Historical data preservation.
- Database migrations.
- Transactional approval workflows.

Attendance events must be stored as immutable source records.

Corrections must be recorded separately.

Calculated attendance sessions must be reproducible from source events and applicable schedule rules.

All timestamps must be stored consistently in UTC and displayed using the organization's timezone, initially Africa/Algiers.

---

# 20. TECHNICAL STACK

Recommended stack:

## Frontend

- Next.js.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Responsive design.
- Internationalization support.

## Backend

- NestJS.
- TypeScript.
- REST API.
- WebSocket where needed.
- Request validation.
- Background jobs.

## Database

- PostgreSQL.
- Prisma ORM.
- Versioned migrations.

## Mobile

- Responsive Progressive Web App.
- Installable on mobile devices.
- Offline attendance queue with controlled synchronization.

## Desktop

- Installable web application initially.
- Tauri integration can be introduced later if native desktop functionality becomes necessary.

## Infrastructure

- Docker.
- Environment-based configuration.
- Automated backups.
- Logging.
- Monitoring.
- Secure deployment.

---

# 21. MULTI-LANGUAGE SUPPORT

The interface must support:

- Arabic.
- French.
- English.

Requirements:

- RTL support for Arabic.
- LTR support for French and English.
- Translated navigation.
- Translated forms.
- Localized date formats.
- Localized numbers.
- DZD currency formatting.

The default organization timezone is Africa/Algiers.

---

# 22. MVP SCOPE

The first production release must contain:

1. Authentication.
2. Role and permission management.
3. Organization management.
4. Multi-branch management.
5. Department management.
6. Employee management.
7. Attendance registration.
8. Check-in and check-out.
9. Break tracking.
10. Shift management.
11. Late arrival calculations.
12. Absence calculations.
13. Working hours calculations.
14. Overtime management.
15. Leave management.
16. Approval workflows.
17. Dashboard.
18. Branch reports.
19. Notifications.
20. Audit logs.
21. CSV and Excel exports.
22. PDF reports.
23. Responsive Web interface.
24. Mobile PWA.
25. Offline attendance synchronization.

Native desktop application, full payroll, AI, CCTV, and advanced business operations are excluded from MVP.

---

# 23. DEVELOPMENT ROADMAP

## Phase 1: Foundation

- Project initialization.
- Database design.
- Authentication.
- RBAC.
- Organization and branch structure.
- Core UI components.

## Phase 2: HR Core

- Employee management.
- Departments.
- Employee profiles.
- User management.

## Phase 3: Attendance Engine

- Attendance events.
- Check-in/out.
- Shifts.
- Breaks.
- Time calculations.
- Overtime.

## Phase 4: Requests and Approvals

- Leave management.
- Attendance corrections.
- Overtime approval.
- Notifications.

## Phase 5: Reporting

- Dashboard.
- Analytics.
- Reports.
- Export functionality.

## Phase 6: Mobile and Offline

- Mobile PWA.
- Employee self-service.
- Offline queue.
- Synchronization.

## Phase 7: Testing and Deployment

- Functional testing.
- Security testing.
- Permission testing.
- Attendance calculation tests.
- Backup and restoration tests.
- Pilot deployment at one branch.
- Gradual deployment to remaining branches.

## Phase 8: Future Expansion

- Task management.
- Payroll.
- AI assistant.
- CCTV security integration.
- Business operations.
- Native desktop if needed.
- SaaS multi-organization deployment.

---

# 24. ACCEPTANCE CRITERIA

The MVP cannot be considered complete until:

1. Administrators can manage multiple branches.
2. Employees can register attendance.
3. Attendance records are correctly associated with employees and branches.
4. Working hours calculations correctly handle breaks.
5. Overnight shifts are calculated correctly.
6. Overtime requires the appropriate approval.
7. Employees cannot modify original attendance events.
8. Corrections preserve historical records.
9. Managers can only access authorized branches.
10. Employees cannot access other employees' private information.
11. Reports match the underlying attendance records.
12. Offline attendance events synchronize without duplication.
13. Audit logs record sensitive changes.
14. The application works on desktop and mobile browsers.
15. The interface supports Arabic RTL and French/English LTR.
16. Backups can be restored successfully.

---

# 25. DEVELOPMENT GUIDELINES FOR CLAUDE CODE

Claude Code must follow these instructions throughout development.

## 25.1 Before Writing Code

1. Read this entire PRD.
2. Analyze all requirements.
3. Identify ambiguities and missing decisions.
4. Propose a technical architecture.
5. Design the database schema.
6. Define module boundaries.
7. Create a development roadmap.
8. Identify security risks.
9. Present the implementation plan before starting major implementation.

Do not start by generating the entire application in one operation.

## 25.2 Development Principles

- Use modular architecture.
- Keep frontend and backend responsibilities separated.
- Avoid duplicated business logic.
- Use reusable UI components.
- Use strict TypeScript.
- Validate all backend inputs.
- Enforce permissions server-side.
- Write database migrations.
- Maintain consistent naming conventions.
- Write automated tests.
- Document APIs.
- Never hardcode secrets.
- Never use production employee data in development.
- Keep the application maintainable and scalable.

## 25.3 Implementation Workflow

For every module:

1. Review requirements.
2. Define data models.
3. Define APIs.
4. Implement backend.
5. Implement frontend.
6. Implement permissions.
7. Write tests.
8. Verify acceptance criteria.
9. Update documentation.
10. Mark the module as completed.

Do not mark a feature as complete before testing it.

## 25.4 Required Project Documentation

Maintain these files:

- PRD.md — Product requirements.
- CLAUDE.md — Persistent instructions for Claude Code.
- ARCHITECTURE.md — System architecture.
- DATABASE.md — Database design.
- API.md — API documentation.
- SECURITY.md — Security policies.
- ROADMAP.md — Development roadmap.
- TASKS.md — Development task tracking.
- CHANGELOG.md — Version history.
- README.md — Setup and installation instructions.

---

# 26. OPEN DECISIONS

These decisions must be confirmed before production deployment:

1. Final attendance hardware: RFID, QR, PIN, or combination.
2. Hosting: Cloud, private infrastructure, or hybrid.
3. Production database hosting location.
4. Employee mobile authentication method.
5. Final payroll rules.
6. Attendance device models and integration protocols.
7. Applicable legal requirements for workplace monitoring.
8. Final employee data retention policies.
9. Notification channels.
10. SaaS commercialization and tenant isolation strategy.

Recommended initial defaults:

- Attendance: RFID + PIN.
- Interfaces: Web + Mobile PWA.
- Desktop: Installable web application.
- Languages: Arabic, French, English.
- Currency: DZD.
- Timezone: Africa/Algiers.
- Initial deployment: Solution Maxi.
- Architecture: Modular and SaaS-ready.
- CCTV: Separate future security subsystem.

---

# FINAL PRODUCT DEFINITION

Workforce OS is a scalable, multi-branch workforce management platform that centralizes employee management, attendance, working hours, overtime, leave, scheduling, reporting, and future business operations.

The first objective is to deliver a reliable MVP for Solution Maxi.

The long-term objective is to evolve Workforce OS into a complete, commercially viable workforce management SaaS product.

**End of PRD v1.0.**