# Roadmap

Status: Foundation, attendance engine, workforce workflows, reporting, and
QR attendance backend implemented.

1. Foundation — complete
   - [x] Project initialization (npm workspaces)
   - [x] Database schema and initial migration
   - [x] JWT authentication and RBAC guards
   - [x] Organization and branch structure
   - [x] Core Next.js shell
2. HR core — partial
   - [x] Employee list and creation
   - [x] Employee self-service profile edits
   - [ ] Admin profile editing, transfers, documents
3. Attendance engine — complete
   - [x] Shift definitions, working days, breaks, grace, and overtime flag
   - [x] Effective-dated shift assignments and `/shifts` UI
   - [x] Immutable attendance events
   - [x] Check-in/out, breaks, temporary exits
   - [x] Lateness, early leave, missing checkout, overnight shifts
   - [x] Dashboard KPIs and derived sessions
   - [x] Attendance correction approval workflow
4. Requests and approvals — complete
   - [x] Leave requests, balances, and approvals
   - [x] Overtime requests and approvals
   - [x] Attendance corrections
   - [x] In-app notifications
5. Reporting — complete for attendance
   - [x] Daily attendance report with CSV/Excel-compatible exports
   - [ ] PDF and additional report types
6. QR attendance — complete
   - [x] Signed branch QR codes and scan audit
   - [x] Admin code management and employee scan UI
   - [x] Camera-based scanning on explicit click with manual fallback
7. Mobile PWA and offline synchronization — partial
   - [x] Installable manifest and service worker
   - [x] Offline fallback and attendance queue with retry
   - [ ] Browser offline verification
8. Testing and deployment — ongoing
   - [x] Unit/e2e tests (27 suites, 226 tests including demo integration),
         builds, typecheck
   - [x] Prepare Render deployment blueprint and production bootstrap
   - [x] Prepare Vercel frontend deployment configuration
   - [ ] Create Render resources and deploy
   - [ ] Deploy the Vercel frontend after approval
   - [ ] Integration tests with a persistent CI database
   - [ ] Backup and restore drill
9. Future expansion — pending
   - [x] Tamper-evident attendance with signed receipts
   - [x] Open payroll rules, explained payslips, version history
   - [x] Self-hosted distribution
   - [x] Fair distribution of nights and weekends ([rules](FAIR_ROTA.md))
   - [x] Shift exchange ([rules](SHIFT_SWAPS.md))
   - [x] Absence simulation ([rules](STAFFING.md))
   - [x] Public holidays ([rules](PUBLIC_HOLIDAYS.md))
   - [x] Copy of one's own data ([content](MY_DATA.md))
   - [x] Employees see who opened their file ([limits](FILE_ACCESS.md))
   - Tasks, AI assistant, CCTV, business operations
