import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CalendarDays,
  Camera,
  ClipboardCheck,
  FolderArchive,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import type {
  AppPage,
  AttendanceRecord,
  ShiftOption,
  UserProfile,
  WorkPlan,
  WorkProgram,
  WorkReport,
} from './lib/types';
import { ApsLogo } from './components/ApsLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingAuth } from './components/LandingAuth';
import { OverviewPage } from './components/OverviewPage';
import { AttendancePage } from './components/AttendancePage';
import { CalendarPage } from './components/CalendarPage';
import { WorkPlansPage } from './components/WorkPlansPage';
import { WorkProgramsPage } from './components/WorkProgramsPage';
import { ReportsPage } from './components/ReportsPage';
import { ArchivePage } from './components/ArchivePage';
import { ProfileModal } from './components/ProfileModal';

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Beranda', icon: LayoutDashboard },
  { id: 'attendance', label: 'Absensi Foto', icon: Camera },
  { id: 'calendar', label: 'Kalender Absensi', icon: CalendarDays },
  { id: 'plans', label: 'Rencana Kerja', icon: ClipboardCheck },
  { id: 'programs', label: 'Program Kerja', icon: Layers },
  { id: 'reports', label: 'Laporan Progress & Hasil', icon: Upload },
  { id: 'archive', label: 'File Penyimpanan Foto', icon: FolderArchive },
];

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [page, setPage] = useState<AppPage>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [workPlans, setWorkPlans] = useState<WorkPlan[]>([]);
  const [workPrograms, setWorkPrograms] = useState<WorkProgram[]>([]);
  const [workReports, setWorkReports] = useState<WorkReport[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(
    async (fbUser: User, adminFlag: boolean) => {
      setLoadingData(true);
      try {
        const attQ = adminFlag
          ? query(collection(db, 'attendance'), limit(200))
          : query(
              collection(db, 'attendance'),
              where('userId', '==', fbUser.uid),
              limit(200)
            );
        const planQ = adminFlag
          ? query(collection(db, 'workPlans'), limit(200))
          : query(
              collection(db, 'workPlans'),
              where('userId', '==', fbUser.uid),
              limit(200)
            );
        const progQ = adminFlag
          ? query(collection(db, 'workPrograms'), limit(200))
          : query(
              collection(db, 'workPrograms'),
              where('userId', '==', fbUser.uid),
              limit(200)
            );
        const repQ = adminFlag
          ? query(collection(db, 'workReports'), limit(200))
          : query(
              collection(db, 'workReports'),
              where('userId', '==', fbUser.uid),
              limit(200)
            );

        const [attSnap, planSnap, progSnap, repSnap] = await Promise.all([
          getDocs(attQ),
          getDocs(planQ),
          getDocs(progQ),
          getDocs(repQ),
        ]);

        const attRows = attSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

        const planRows = planSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkPlan, 'id'>) }))
          .sort((a, b) => b.targetDate.localeCompare(a.targetDate));

        const progRows = progSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkProgram, 'id'>) }))
          .sort((a, b) => a.code.localeCompare(b.code));

        const repRows = repSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkReport, 'id'>) }))
          .sort((a, b) => {
            const cmp = b.workDate.localeCompare(a.workDate);
            return cmp !== 0 ? cmp : b.workTime.localeCompare(a.workTime);
          });

        setAttendanceRecords(attRows);
        setWorkPlans(planRows);
        setWorkPrograms(progRows);
        setWorkReports(repRows);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'workspace');
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  // Ensure user profile exists & detect admin role
  useEffect(() => {
    if (!authReady || !user) {
      setProfile(null);
      setIsAdmin(false);
      setAttendanceRecords([]);
      setWorkPlans([]);
      setWorkPrograms([]);
      setWorkReports([]);
      return;
    }

    let cancelled = false;

    const bootstrapUser = async () => {
      try {
        let adminFlag =
          Boolean(user.emailVerified) && user.email === ADMIN_EMAIL;

        if (!adminFlag) {
          try {
            const adminDoc = await getDoc(doc(db, 'admins', user.uid));
            if (adminDoc.exists()) {
              adminFlag = true;
            }
          } catch {
            adminFlag = false;
          }
        }

        const profileRef = doc(db, 'users', user.uid);
        const snap = await getDoc(profileRef);
        let userProfile: UserProfile;

        if (snap.exists()) {
          userProfile = snap.data() as UserProfile;
        } else {
          const initialProfile: UserProfile = {
            uid: user.uid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'Petugas APS').slice(
              0,
              120
            ),
            position: adminFlag ? 'Koordinator Operasional Mushola' : 'Petugas Layanan Mushola',
            unit: 'Mushola KCIC Padalarang',
            defaultShift: 'Pagi (06.00 - 14.00)',
            photoURL: user.photoURL?.startsWith('https://') ? user.photoURL : '',
            employeeId: '',
          };
          await setDoc(profileRef, {
            ...initialProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          userProfile = initialProfile;
        }

        if (cancelled) return;
        setIsAdmin(adminFlag);
        setProfile(userProfile);
        await loadWorkspaceData(user, adminFlag);
      } catch (err) {
        if (!cancelled) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
      }
    };

    bootstrapUser();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, loadWorkspaceData]);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Gagal masuk dengan Google. Pastikan popup diizinkan lalu coba kembali.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setPage('overview');
  };

  const handleSaveProfile = async (data: {
    displayName: string;
    position: string;
    unit: string;
    defaultShift: ShiftOption;
    employeeId: string;
  }) => {
    if (!user || !profile) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: data.displayName,
        position: data.position,
        unit: data.unit,
        defaultShift: data.defaultShift,
        employeeId: data.employeeId,
        updatedAt: serverTimestamp(),
      });
      setProfile({ ...profile, ...data });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    await loadWorkspaceData(user, isAdmin);
  }, [user, isAdmin, loadWorkspaceData]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#082419] flex items-center justify-center">
        <div className="text-center space-y-3">
          <ApsLogo variant="light" />
          <p className="text-xs text-white/70">Memuat aplikasi Mushola KCIC Padalarang...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingAuth
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#F6F8F6] flex items-center justify-center">
        <p className="text-sm text-[#52635A]">Menyiapkan profil petugas...</p>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((i) => i.id === page) || NAV_ITEMS[0];

  const handleNavigate = (next: AppPage) => {
    setPage(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F6F8F6] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white border-r border-[#E0E6E2] sticky top-0 h-screen">
        <div className="p-5 border-b border-[#E0E6E2] space-y-2.5">
          <ApsLogo variant="dark" compact />
          <div>
            <div className="text-sm font-bold text-[#111C16] leading-tight">
              Mushola KCIC Padalarang
            </div>
            <div className="text-[11px] text-[#52635A] mt-0.5">
              Stasiun Kereta Cepat Padalarang
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu Utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#EBF3EF] text-[#0D4A32] font-semibold'
                    : 'text-[#52635A] hover:bg-[#F6F8F6] hover:text-[#111C16]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-[#E0E6E2] space-y-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#E0E6E2] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#0D4A32] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {profile.displayName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#111C16] truncate">
                {profile.displayName}
              </div>
              <div className="text-[11px] text-[#52635A] truncate">
                {isAdmin ? 'Admin · ' : ''}
                {profile.position}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#111C16] bg-[#F6F8F6] hover:bg-[#EBF3EF] rounded-lg transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              Profil
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#E0E6E2]">
            <div className="p-5 border-b border-[#E0E6E2] flex items-center justify-between gap-3">
              <ApsLogo variant="dark" compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#52635A] hover:text-[#111C16] rounded-lg"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium text-left ${
                      active
                        ? 'bg-[#EBF3EF] text-[#0D4A32] font-semibold'
                        : 'text-[#52635A] hover:bg-[#F6F8F6]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E0E6E2] flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowProfileModal(true);
                }}
                className="flex-1 px-3 py-2 text-xs font-semibold text-[#111C16] bg-[#F6F8F6] rounded-lg"
              >
                Profil
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex-1 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 rounded-lg"
              >
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#E0E6E2] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#111C16] rounded-lg hover:bg-[#F6F8F6]"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#7D8F85] whitespace-nowrap">
                Mushola KCIC Padalarang
              </span>
              <span className="hidden sm:inline text-[#C8D2CC]">/</span>
              <span className="font-semibold text-[#111C16] truncate whitespace-nowrap">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {page !== 'attendance' && (
              <button
                type="button"
                onClick={() => handleNavigate('attendance')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Absensi Foto</span>
                <span className="sm:hidden">Absen</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loadingData &&
          attendanceRecords.length === 0 &&
          workPlans.length === 0 &&
          workPrograms.length === 0 &&
          workReports.length === 0 ? (
            <div className="space-y-4">
              <div className="h-44 rounded-xl bg-white border border-[#E0E6E2] animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-xl bg-white border border-[#E0E6E2] animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : page === 'overview' ? (
            <OverviewPage
              profile={profile}
              attendanceRecords={attendanceRecords}
              workPlans={workPlans}
              workPrograms={workPrograms}
              workReports={workReports}
              onNavigate={handleNavigate}
            />
          ) : page === 'attendance' ? (
            <AttendancePage
              profile={profile}
              isAdmin={isAdmin}
              records={attendanceRecords}
              onRefresh={refreshWorkspace}
            />
          ) : page === 'calendar' ? (
            <CalendarPage
              records={attendanceRecords}
              reports={workReports}
              onNavigate={handleNavigate}
            />
          ) : page === 'plans' ? (
            <WorkPlansPage
              profile={profile}
              isAdmin={isAdmin}
              plans={workPlans}
              onRefresh={refreshWorkspace}
            />
          ) : page === 'programs' ? (
            <WorkProgramsPage
              profile={profile}
              isAdmin={isAdmin}
              programs={workPrograms}
              onRefresh={refreshWorkspace}
            />
          ) : page === 'reports' ? (
            <ReportsPage
              profile={profile}
              isAdmin={isAdmin}
              reports={workReports}
              plans={workPlans}
              programs={workPrograms}
              onRefresh={refreshWorkspace}
              onNavigate={handleNavigate}
            />
          ) : (
            <ArchivePage
              profile={profile}
              isAdmin={isAdmin}
              attendanceRecords={attendanceRecords}
              reports={workReports}
              plans={workPlans}
              programs={workPrograms}
              onRefresh={refreshWorkspace}
            />
          )}
        </main>
      </div>

      {showProfileModal && (
        <ProfileModal
          profile={profile}
          onClose={() => setShowProfileModal(false)}
          onSave={handleSaveProfile}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
