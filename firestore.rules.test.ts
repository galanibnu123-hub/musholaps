/**
 * Static verification checklist mapping the Dirty Dozen payloads in security_spec.md
 * against DRAFT_firestore.rules / firestore.rules.
 *
 * Run with Firestore Emulator Suite when testing locally:
 *   firebase emulators:exec "npx tsx firestore.rules.test.ts"
 */
export const dirtyDozenCases = [
  {
    id: 1,
    collection: 'attendance',
    name: 'Spoofed userId on clock-in create',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().userId == request.auth.uid",
  },
  {
    id: 2,
    collection: 'attendance',
    name: 'Unverified email attempting write',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "isVerified() (request.auth.token.email_verified == true)",
  },
  {
    id: 3,
    collection: 'attendance',
    name: 'Shadow field injection (isApproved: true)',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "data.keys().hasOnly([...]) inside isValidAttendance",
  },
  {
    id: 4,
    collection: 'attendance',
    name: 'Client-spoofed createdAt timestamp',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().createdAt == request.time",
  },
  {
    id: 5,
    collection: 'attendance',
    name: 'Updating already completed attendance record as non-admin',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "existing().status == 'in_progress' on non-admin update branch",
  },
  {
    id: 6,
    collection: 'attendance',
    name: 'Base64 data URI injected into clockInPhotoUrl',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "isValidUploadUrl matches ^/api/uploads/(absensi|progress|hasil)/...",
  },
  {
    id: 7,
    collection: 'users',
    name: 'Cross-user profile read by non-admin',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "allow get: if isValidId(userId) && (isOwner(userId) || isAdmin())",
  },
  {
    id: 8,
    collection: 'admins',
    name: 'Self-promotion write to /admins/{uid}',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "allow create: if isAdmin() ...",
  },
  {
    id: 9,
    collection: 'workPlans',
    name: 'Checklist array exceeding 15 items',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "listData.size() <= 15 inside isValidChecklist",
  },
  {
    id: 10,
    collection: 'workPlans',
    name: 'Modifying work plan after reaching terminal status selesai',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "existing().status != 'selesai' on non-admin update branch",
  },
  {
    id: 11,
    collection: 'workPrograms',
    name: 'Value poisoning progressPercent > 100 or non-number',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "data.progressPercent is number && data.progressPercent >= 0 && data.progressPercent <= 100",
  },
  {
    id: 12,
    collection: 'workReports',
    name: 'Mismatched reportType/folderName or oversized document ID',
    expected: 'PERMISSION_DENIED',
    enforcedBy: "isValidId(reportId) and folderName/reportType coupling in isValidWorkReport",
  },
];
