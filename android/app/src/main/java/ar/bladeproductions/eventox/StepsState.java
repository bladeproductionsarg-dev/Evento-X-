package ar.bladeproductions.eventox;

import java.text.NumberFormat;
import java.util.Locale;

/**
 * What the app and the widget show about today's steps. Pure Java so the rules can be unit tested:
 * a stored total only counts as "today" when it was read on today's local date.
 */
final class StepsState {
    static final String READY = "ready";
    static final String EMPTY = "empty";
    static final String PENDING = "pending";
    static final String PERMISSION = "permission";
    static final String UNAVAILABLE = "unavailable";

    final String status;
    final long count;
    final String day;
    final long readAt;
    final String error;

    StepsState(String status, long count, String day, long readAt, String error) {
        this.status = status;
        this.count = count;
        this.day = day;
        this.readAt = readAt;
        this.error = error;
    }

    static StepsState read(String day, Long count, long readAt) {
        return count == null ? new StepsState(EMPTY, 0, day, readAt, null) : new StepsState(READY, count, day, readAt, null);
    }

    /** Decides what to show now from the last stored reading. */
    static StepsState forDisplay(StepsState stored, String today, boolean available, boolean permitted) {
        long lastRead = stored == null ? 0 : stored.readAt;
        if (!available) return new StepsState(UNAVAILABLE, 0, today, lastRead, null);
        if (!permitted) return new StepsState(PERMISSION, 0, today, lastRead, null);
        if (stored == null || !today.equals(stored.day) || (!READY.equals(stored.status) && !EMPTY.equals(stored.status)))
            return new StepsState(PENDING, 0, today, lastRead, stored == null ? null : stored.error);
        return stored;
    }

    boolean hasNumber() { return READY.equals(status) || EMPTY.equals(status); }

    String headline(Locale locale) {
        return hasNumber() ? NumberFormat.getIntegerInstance(locale).format(count) : "—";
    }

    /** Short line under the number. `time` is the formatted time of the last reading. */
    String caption(String time, boolean canReadInBackground) {
        switch (status) {
            case READY: return "Actualizado " + time;
            case EMPTY: return "Sin pasos registrados hoy · " + time;
            case PERMISSION: return "Falta permiso · Tocá para habilitarlo";
            case UNAVAILABLE: return "Health Connect no está disponible";
            default:
                if (readAt == 0) return "Pendiente · Tocá para leer";
                return canReadInBackground ? "Pendiente · Última lectura ayer " + time : "Pendiente · Abrí Evento X para actualizar";
        }
    }

    static Locale locale() { return new Locale("es", "AR"); }
}
