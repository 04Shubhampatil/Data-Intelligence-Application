INSERT INTO `Role` (`id`, `name`, `description`, `permissions`, `createdAt`, `updatedAt`)
VALUES ('role_hr', 'HR', 'Review assigned job applications', JSON_ARRAY('applications:review_assigned'), CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));

CREATE TABLE `HrJobScope` (
  `userId` VARCHAR(191) NOT NULL,
  `key` VARCHAR(100) NOT NULL,
  PRIMARY KEY (`userId`, `key`),
  CONSTRAINT `HrJobScope_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CandidateRegistration`
  ADD COLUMN `hrAssigneeId` VARCHAR(191) NULL,
  ADD INDEX `CandidateRegistration_hrAssigneeId_idx` (`hrAssigneeId`),
  ADD CONSTRAINT `CandidateRegistration_hrAssigneeId_fkey` FOREIGN KEY (`hrAssigneeId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `JobApplication`
  ADD COLUMN `hrAssigneeId` VARCHAR(191) NULL,
  ADD INDEX `JobApplication_hrAssigneeId_idx` (`hrAssigneeId`),
  ADD CONSTRAINT `JobApplication_hrAssigneeId_fkey` FOREIGN KEY (`hrAssigneeId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `JobApplicationDecision` (
  `id` VARCHAR(191) NOT NULL,
  `applicationId` VARCHAR(32) NOT NULL,
  `previousStatus` ENUM('PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'SELECTED', 'REJECTED') NULL,
  `status` ENUM('PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'SELECTED', 'REJECTED') NOT NULL,
  `reviewerId` VARCHAR(191) NULL,
  `reviewerName` VARCHAR(191) NULL,
  `reviewerRole` VARCHAR(191) NULL,
  `reason` VARCHAR(300) NULL,
  `decidedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `JobApplicationDecision_applicationId_decidedAt_idx` (`applicationId`, `decidedAt`),
  CONSTRAINT `JobApplicationDecision_applicationId_fkey` FOREIGN KEY (`applicationId`) REFERENCES `JobApplication` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `JobApplicationDecision` (`id`, `applicationId`, `status`, `reviewerId`, `reviewerName`, `reviewerRole`, `reason`, `decidedAt`)
SELECT UUID(), a.`id`, a.`status`, a.`reviewedById`, COALESCE(u.`name`, u.`username`), r.`name`, a.`reviewNote`, COALESCE(a.`reviewedAt`, a.`createdAt`)
FROM `JobApplication` a
LEFT JOIN `User` u ON u.`id` = a.`reviewedById`
LEFT JOIN `Role` r ON r.`id` = u.`roleId`
WHERE a.`status` IN ('SELECTED', 'REJECTED');
