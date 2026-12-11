package ar.bladeproductions.eventox;

import java.text.NumberFormat;
import java.util.Locale;

/**
 * What the app and the widget show about today's steps. Pure Java so the rules can be unit tested:
 * a number only counts as "today" when it was read on today's local date.
 */
final class StepsState {
    static final String READY = "ready";
    static final String EMPTY = "empty";
    static final String PENDING = "pending";
    static final String PERMISSION = "permission";
    static final String UNAVAILABLE = "unavailable";

    final String status;
    final long count;      // Health Connect total plus the sensor steps it does not hold yet
    final String day;
    final long readAt;     // time the number corresponds to
    final String error;
    final long synced;     // last Health Connect total
    final long syncedAt;
    final long pending;    // sensor steps on top of it
    final boolean live;

    StepsState(String status, long count, String day, long readAt, String error, long synced, long syncedAt, long pending, boolean live) {
        this.status = status;
        this.count = count;
        this.day = day;
        this.readAt = readAt;
        this.error = error;
        this.synced = synced;
        this.syncedAt = syncedAt;
        this.pending = pending;
        this.live = live;
    }

    StepsState(String status, long count, String day, long readAt, String error) {
        this(status, count, day, readAt, error, count, readAt, 0, false);
    }

    /**
     * Decides what to show now. {@code empty} is a Health Connect answer without any steps today (and the
     * sensor did not add any either); 0 read from data is still a number.
     */
    static StepsState forDisplay(StepsLedger ledger, String today, boolean available, boolean permitted, String error) {
        long lastRead = ledger == null ? 0 : ledger.updatedAt();
        if (!available) return new StepsState(UNAVAILABLE, 0, today, lastRead, null);
        if (!permitted) return new StepsState(PERMISSION, 0, today, lastRead, null);
        if (ledger == null || !today.equals(ledger.day) || !ledger.hcKnown)
            return new StepsState(PENDING, 0, today, lastRead, error, 0, 0, 0, ledger != null && today.equals(ledger.day) && ledger.live());
        long pending = ledger.pending();
        String status = ledger.hcEmpty && pending == 0 && ledger.hcTotal == 0 ? EMPTY : READY;
        return new StepsState(status, ledger.total(), today, ledger.updatedAt(), null, ledger.hcTotal, ledger.hcReadAt, pending, ledger.live());
    }

    boolean hasNumber() { return READY.equals(status) || EMPTY.equals(status); }

    String headline(Locale locale) {
        return hasNumber() ? NumberFormat.getIntegerInstance(locale).format(count) : "—";
    }

    /**
     * Short line under the number. It always says which day and time the number is, so a widget that Android
     * could not refresh never passes yesterday's total as today's. `time` is the formatted {@link #readAt}.
     */
    String caption(String dayLabel, String time, boolean canReadInBackground) {
        switch (status) {
            case READY: return dayLabel + " · " + time;
            case EMPTY: return dayLabel + " · sin pasos registrados · " + time;
            case PERMISSION: return "Falta permiso · Tocá para habilitarlo";
            case UNAVAILABLE: return "Health Connect no está disponible";
            default:
                if (readAt == 0) return "Pendiente · Tocá para leer";
                return canReadInBackground ? "Pendiente · todavía sin lectura de hoy" : "Pendiente · Abrí Evento X para actualizar";
        }
    }

    static Locale locale() { return new Locale("es", "AR"); }

    /** "Lun 7": the widget names the day of the number, so a late refresh never passes yesterday as today. */
    static String dayLabel(java.time.LocalDate date) {
        String[] names = { "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom" };
        return names[date.getDayOfWeek().getValue() - 1] + " " + date.getDayOfMonth();
    }

    static final long LAST_STEP = 6 * 60_000L;

    // The next inexact alarm on the way to `target` (the widget's 00:00:20): the target itself once it is at most
    // 6 minutes away; otherwise a step that leaves at least 5 minutes (and at least half the remaining time)
    // before it. Android may deliver an inexact alarm up to 3/4 of its lead time late, so a step still lands
    // before the target and the next one is set closer; the last one fires by about 00:05.
    static long midnightStep(long now, long target) {
        long remaining = target - now;
        if (remaining <= LAST_STEP) return target;
        return target - Math.max(5 * 60_000L, remaining / 2);
    }
}
