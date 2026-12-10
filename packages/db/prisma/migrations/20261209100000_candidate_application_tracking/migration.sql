CREATE TABLE `CandidateAccount` (
  `mobile` VARCHAR(10) NOT NULL,
  `otpHash` VARCHAR(64) NULL,
  `otpExpiresAt` DATETIME(3) NULL,
  `otpIssuedAt` DATETIME(3) NULL,
  `otpAttempts` INTEGER NOT NULL DEFAULT 0,
  `sessionVersion` INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (`mobile`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CandidateRegistration`
  ADD COLUMN `draftEncrypted` LONGTEXT NULL,
  ADD COLUMN `draftFiles` JSON NULL,
  ADD COLUMN `draftRevision` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `lastActivityAt` DATETIME(3) NULL;

ALTER TABLE `JobApplication`
  ADD COLUMN `registrationId` VARCHAR(191) NULL,
  ADD COLUMN `publicMobile` VARCHAR(10) NULL;

UPDATE `JobApplication` a
JOIN `CandidateRegistration` r
  ON r.`id` = (
    SELECT MIN(legacy.`id`) FROM `CandidateRegistration` legacy
    WHERE legacy.`mobile` = a.`mobile` AND legacy.`positionSlug` = a.`positionSlug`
      AND legacy.`officeId` = a.`officeId` AND legacy.`status` = 'APPROVED'
      AND legacy.`reviewNote` = 'Completed through admin-generated application link'
  )
SET a.`registrationId` = r.`id`;

UPDATE `JobApplication` SET `publicMobile` = `mobile` WHERE `registrationId` IS NULL;

ALTER TABLE `JobApplication`
  DROP INDEX `JobApplication_positionSlug_mobile_key`,
  ADD UNIQUE INDEX `JobApplication_positionSlug_publicMobile_key` (`positionSlug`, `publicMobile`),
  ADD UNIQUE INDEX `JobApplication_registrationId_key` (`registrationId`),
  ADD INDEX `JobApplication_mobile_idx` (`mobile`),
  ADD CONSTRAINT `JobApplication_registrationId_fkey` FOREIGN KEY (`registrationId`) REFERENCES `CandidateRegistration`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  MODIFY `status` ENUM('PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'SELECTED', 'REJECTED') NOT NULL DEFAULT 'PENDING';

INSERT INTO `CandidateAccount` (`mobile`)
SELECT `mobile` FROM `CandidateRegistration` WHERE `positionSlug` IS NOT NULL AND `officeId` IS NOT NULL
UNION
SELECT `mobile` FROM `JobApplication`;
