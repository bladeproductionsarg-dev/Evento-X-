package ar.bladeproductions.eventox;

/** When a location fix proves that you are at the gym. Shared by the geofence and the in-app check. */
final class GymRules {
    private GymRules() { }

    /** Largest accuracy circle we trust: the gym radius, but never stricter than 150 m. */
    static double maxAccuracy(double radius) { return Math.max(radius, 150); }

    static boolean preciseEnough(float accuracy, double radius) { return accuracy > 0 && accuracy <= maxAccuracy(radius); }

    static boolean inside(double distance, float accuracy, double radius) {
        return preciseEnough(accuracy, radius) && distance <= radius;
    }
}
