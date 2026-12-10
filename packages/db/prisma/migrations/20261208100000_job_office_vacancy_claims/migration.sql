CREATE TABLE `JobOfficeClaim` (
  `officeId` VARCHAR(8) NOT NULL,
  `applicationId` VARCHAR(32) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `JobOfficeClaim_applicationId_key`(`applicationId`),
  PRIMARY KEY (`officeId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `JobOfficeClaim` (`officeId`, `applicationId`, `createdAt`)
SELECT `officeId`, MIN(`id`), MIN(`createdAt`)
FROM `JobApplication`
WHERE `officeId` IS NOT NULL
GROUP BY `officeId`;

ALTER TABLE `JobOfficeClaim`
  ADD CONSTRAINT `JobOfficeClaim_applicationId_fkey`
  FOREIGN KEY (`applicationId`) REFERENCES `JobApplication`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
