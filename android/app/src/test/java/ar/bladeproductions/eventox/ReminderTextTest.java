package ar.bladeproductions.eventox;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** 0.8.1: the 20:00 reminder says only what is still missing today, and nothing when the day is done. */
public class ReminderTextTest {
    @Test public void nothingMissingMeansNoReminder() {
        assertNull(EventoNotify.reminderText(true, true, 9000, 8000, 5, 2));
        assertNull(EventoNotify.reminderText(false, false, 8000, 8000, 5, 2));
    }

    @Test public void unknownStepsNeverAskForSteps() {
        assertNull(EventoNotify.reminderText(false, false, -1, 8000, 5, 2));
    }

    @Test public void gymMissingOnAGymDay() {
        String text = EventoNotify.reminderText(true, false, 9000, 8000, 12, 0);
        assertTrue(text, text.startsWith("Hoy toca gimnasio y todavía no fuiste."));
        assertTrue(text, text.contains("racha de 12 días"));
    }

    @Test public void stepsMissingSaysHowMany() {
        String text = EventoNotify.reminderText(false, false, 6500, 8000, 3, 4);
        assertTrue(text, text.startsWith("Te faltan 1.500 pasos"));
        assertTrue(text, text.contains("racha de pasos de 4 días"));
    }

    @Test public void bothMissing() {
        String text = EventoNotify.reminderText(true, false, 1000, 8000, 1, 0);
        assertEquals("Hoy te falta ir al gimnasio y 7.000 pasos para la meta. No pierdas tu racha de 1 día.", text);
    }
}
