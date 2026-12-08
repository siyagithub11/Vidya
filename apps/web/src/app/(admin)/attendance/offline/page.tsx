import { OfflineAttendance } from './offline-attendance';

// Saved by the service worker and shown when a staff page cannot load (no internet).
// Works only from what is kept on this phone; see lib/offline/att-store.ts.
export default function OfflineAttendancePage() {
  return <OfflineAttendance />;
}
