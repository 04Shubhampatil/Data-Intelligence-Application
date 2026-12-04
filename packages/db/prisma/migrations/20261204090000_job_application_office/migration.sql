-- Job applications are now for one dispensary, picked by district and taluka (2026-12-04). Hand-written.
ALTER TABLE `JobApplication`
  DROP COLUMN `preference`,
  ADD COLUMN `taluka` VARCHAR(80) NULL,
  ADD COLUMN `officeId` VARCHAR(8) NULL,
  ADD COLUMN `office` VARCHAR(150) NULL;
