ALTER TABLE `CandidateRegistration`
  ADD COLUMN `prefix` VARCHAR(20) NULL,
  ADD COLUMN `firstName` VARCHAR(60) NULL,
  ADD COLUMN `lastName` VARCHAR(60) NULL,
  ADD COLUMN `fatherName` VARCHAR(150) NULL,
  ADD COLUMN `aadhaarLast4` VARCHAR(4) NULL,
  ADD COLUMN `districtId` VARCHAR(191) NULL,
  ADD COLUMN `taluka` VARCHAR(100) NULL,
  ADD COLUMN `positionSlug` VARCHAR(191) NULL,
  ADD COLUMN `officeId` VARCHAR(20) NULL;

CREATE INDEX `CandidateRegistration_districtId_idx` ON `CandidateRegistration`(`districtId`);

ALTER TABLE `CandidateRegistration`
  ADD CONSTRAINT `CandidateRegistration_districtId_fkey`
  FOREIGN KEY (`districtId`) REFERENCES `District`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
