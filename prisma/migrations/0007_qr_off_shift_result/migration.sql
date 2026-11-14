-- QR scans outside the assigned shift window must be rejected explicitly
-- instead of being interpreted as a check-out from an unrelated event.
ALTER TYPE "QrScanResult" ADD VALUE IF NOT EXISTS 'off_shift';
