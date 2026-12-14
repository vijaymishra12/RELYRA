package dev.relyra;

record Policy(int minimum, double maxError, double maxMillis, int seconds) {
    Policy {
        if (minimum < 1 || maxError < 0 || maxError > 1 || maxMillis <= 0 || seconds < 5
                || !Double.isFinite(maxError + maxMillis)) throw new IllegalArgumentException();
    }

    String decide(int weight, long age, double count, double errors, double millis) {
        if (!Double.isFinite(count + errors + millis) || errors < 0 || errors > count || millis < 0)
            return "HOLD missing metrics";
        if (count < minimum) return "HOLD insufficient samples";
        if (errors / count > maxError) return "ROLLBACK error rate exceeded";
        if (millis / count > maxMillis) return "ROLLBACK mean latency exceeded";
        if (age < seconds) return "HOLD observing";
        return weight == 100 ? "SUCCESS final stage verified" : "ADVANCE within limits";
    }
}
