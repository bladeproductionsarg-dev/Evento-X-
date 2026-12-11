package ar.bladeproductions.eventox;

import java.util.ArrayList;
import java.util.List;

/**
 * Today's steps as the sum of two sources that must never count the same step twice.
 *
 * <ul>
 *   <li><b>Health Connect</b> keeps the consolidated daily total (phone, watch, other apps, already
 *   de-duplicated by its priority list). It is the base.</li>
 *   <li><b>The phone's step sensor</b>, only while Inicio or Pasos are on screen, gives the immediate
 *   reaction. Each visible stretch is a {@link Session} with its start, end and the steps counted.</li>
 * </ul>
 *
 * Reconciliation, per stretch: Health Connect is asked how many steps it already holds <i>inside that
 * stretch's own time window</i> ({@code synced}). Each reconciliation cuts the open stretch, so every window
 * compares the sensor and Health Connect over exactly the same minutes. Only the excess of the sensor over that number is
 * added on top of the total:
 *
 * <pre>shown = healthConnectTotal + Σ max(0, session.steps − session.synced)</pre>
 *
 * Example: open with 4,200 and walk 30 → 4,200 + (30 − 0) = 4,230. Health Connect later writes 12 of
 * them (partial sync) → 4,212 + (30 − 12) = 4,230. It writes all 30 → 4,230 + 0. A watch that also
 * counted that walk (say 33) raises both the total and {@code synced}: 4,233 + max(0, 30 − 33) = 4,233.
 * Data that arrives late for earlier hours only moves the total.
 *
 * When the overlap cannot be known for certain the rule leans towards counting less, never twice:
 * a Health Connect record that straddles a session boundary is credited to the session as Health
 * Connect reports it, a failed read keeps the last known {@code synced}, and without a Health Connect
 * total for today nothing is shown as today's total. This class is pure Java so it can be unit tested.
 */
final class StepsLedger {
    static final int MAX_SESSIONS = 40;

    static final class Session {
        long start;
        long end;      // 0 while the sensor is listening
        long steps;    // counted by the sensor in [start, end]
        long synced;   // what Health Connect holds inside [start, end], last time we asked
        long lastStepAt;
        long checkedAt;  // last time Health Connect answered for this window (memory only)

        Session(long start, long end, long steps, long synced, long lastStepAt) {
            this.start = start;
            this.end = end;
            this.steps = steps;
            this.synced = synced;
            this.lastStepAt = lastStepAt;
        }

        long pending() { return Math.max(0, steps - synced); }
        boolean open() { return end == 0; }
        long windowEnd(long now) { return open() ? now : end; }
    }

    String day;
    boolean hcKnown;   // a Health Connect total was read today
    long hcTotal;
    long hcReadAt;
    boolean hcEmpty;   // Health Connect answered "no steps today" (as opposed to 0 read from records)
    final List<Session> sessions = new ArrayList<>();

    StepsLedger(String day) { this.day = day; }

    /** Steps the sensor saw that Health Connect does not hold yet. */
    long pending() {
        long sum = 0;
        for (Session s : sessions) sum += s.pending();
        return sum;
    }

    /** What the app and the widget show as today's total, or -1 without a Health Connect total for today. */
    long total() { return hcKnown ? hcTotal + pending() : -1; }

    long lastStepAt() {
        long last = 0;
        for (Session s : sessions) last = Math.max(last, s.lastStepAt);
        return last;
    }

    /** Time the shown number corresponds to: the newest of the last Health Connect read and the last sensed step. */
    long updatedAt() { return Math.max(hcReadAt, pending() > 0 ? lastStepAt() : 0); }

    Session openSession() {
        for (Session s : sessions) if (s.open()) return s;
        return null;
    }

    boolean live() { return openSession() != null; }

    /** A new day starts empty: yesterday's total and sensor stretches never show as today's. */
    boolean rollover(String today, long now) {
        if (today.equals(day)) return false;
        boolean wasLive = live();
        day = today;
        hcKnown = false;
        hcTotal = 0;
        hcReadAt = 0;
        hcEmpty = false;
        sessions.clear();
        if (wasLive) sessions.add(new Session(now, 0, 0, 0, 0));
        return true;
    }

    void start(long now) {
        if (live()) return;
        sessions.add(new Session(now, 0, 0, 0, 0));
        trim();
    }

    void stop(long now) {
        Session s = openSession();
        if (s == null) return;
        s.end = Math.max(s.start, now);
        // A stretch without steps, or fully in Health Connect already, can no longer change the total.
        if (s.pending() == 0) sessions.remove(s);
    }

    /** The sensor counted {@code delta} more steps in the open stretch. */
    boolean sensed(long delta, long now) {
        Session s = openSession();
        if (s == null || delta <= 0) return false;
        s.steps += delta;
        s.lastStepAt = now;
        return true;
    }

    /**
     * Before asking Health Connect, the open stretch is cut at {@code at}: the part before is compared only with
     * what Health Connect holds for that same time, and steps walked afterwards start a new comparison. So a
     * watch that reported more steps for an earlier minute never hides steps walked later.
     */
    void cut(long at) {
        Session s = openSession();
        if (s == null || s.steps == 0 || at <= s.start) return;
        s.end = at;
        sessions.add(new Session(at, 0, 0, 0, 0));
        trim();
    }

    /** A fresh Health Connect total for today. */
    void healthConnectTotal(Long total, long readAt) {
        hcKnown = true;
        hcEmpty = total == null;
        hcTotal = total == null ? 0 : Math.max(0, total);
        hcReadAt = readAt;
    }

    /** Health Connect's steps inside one session's window, as answered for the window that was asked. */
    void healthConnectWindow(long start, long synced) { healthConnectWindow(start, synced, 0); }

    void healthConnectWindow(long start, long synced, long checkedAt) {
        for (Session s : new ArrayList<>(sessions)) {
            if (s.start != start) continue;
            s.synced = Math.max(0, synced);
            s.checkedAt = checkedAt;
            if (!s.open() && s.pending() == 0) sessions.remove(s);
        }
    }

    private void trim() {
        // Settled stretches go first; then the two oldest closed ones are joined into one window (their steps
        // and what Health Connect held for each add up), so nothing that still adds steps is ever dropped.
        sessions.removeIf(s -> !s.open() && s.pending() == 0);
        while (sessions.size() > MAX_SESSIONS) {
            Session a = sessions.get(0), b = sessions.get(1);
            if (a.open() || b.open()) break;
            sessions.remove(1);
            a.end = b.end;
            a.steps += b.steps;
            a.synced += b.synced;
            a.lastStepAt = Math.max(a.lastStepAt, b.lastStepAt);
        }
    }

    // ---- Storage: a short line per session, no locations, no per-step data.

    String encode() {
        StringBuilder out = new StringBuilder();
        out.append(day).append('|').append(hcKnown ? 1 : 0).append('|').append(hcTotal).append('|').append(hcReadAt).append('|').append(hcEmpty ? 1 : 0).append('|');
        for (int i = 0; i < sessions.size(); i++) {
            Session s = sessions.get(i);
            if (i > 0) out.append(';');
            out.append(s.start).append(',').append(s.end).append(',').append(s.steps).append(',').append(s.synced).append(',').append(s.lastStepAt);
        }
        return out.toString();
    }

    static StepsLedger decode(String text, String today) {
        if (text == null) return null;
        try {
            String[] parts = text.split("\\|", -1);
            StepsLedger ledger = new StepsLedger(parts[0]);
            ledger.hcKnown = "1".equals(parts[1]);
            ledger.hcTotal = Long.parseLong(parts[2]);
            ledger.hcReadAt = Long.parseLong(parts[3]);
            ledger.hcEmpty = "1".equals(parts[4]);
            if (parts.length > 5 && !parts[5].isEmpty()) {
                for (String item : parts[5].split(";")) {
                    String[] f = item.split(",");
                    ledger.sessions.add(new Session(Long.parseLong(f[0]), Long.parseLong(f[1]), Long.parseLong(f[2]), Long.parseLong(f[3]), Long.parseLong(f[4])));
                }
            }
            return ledger;
        } catch (RuntimeException e) {
            return null;
        }
    }
}
