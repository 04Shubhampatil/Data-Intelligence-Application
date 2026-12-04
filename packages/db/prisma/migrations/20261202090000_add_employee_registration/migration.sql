-- Add employee in the app + public candidate registration (2026-12-02). Hand-written; table names in schema case.
ALTER TABLE `Candidate`
  ADD COLUMN `origin` ENUM('SYNC', 'ADMIN', 'REGISTRATION') NOT NULL DEFAULT 'SYNC',
  ADD COLUMN `createdById` VARCHAR(191) NULL;
CREATE INDEX `Candidate_origin_idx` ON `Candidate`(`origin`);

CREATE TABLE `CandidateRegistration` (
  `id` VARCHAR(191) NOT NULL,
  `departmentHeadId` VARCHAR(191) NOT NULL,
  `departmentId` VARCHAR(191) NULL,
  `subProjectId` VARCHAR(191) NULL,
  `designationId` VARCHAR(191) NULL,
  `fullName` VARCHAR(150) NOT NULL,
  `mobile` VARCHAR(10) NOT NULL,
  `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  `reviewNote` VARCHAR(300) NULL,
  `reviewedById` VARCHAR(191) NULL,
  `reviewedAt` DATETIME(3) NULL,
  `candidateId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `CandidateRegistration_candidateId_key`(`candidateId`),
  INDEX `CandidateRegistration_status_createdAt_idx`(`status`, `createdAt`),
  INDEX `CandidateRegistration_mobile_idx`(`mobile`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CandidateRegistration` ADD CONSTRAINT `CandidateRegistration_departmentHeadId_fkey` FOREIGN KEY (`departmentHeadId`) REFERENCES `DepartmentHead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `CandidateRegistration` ADD CONSTRAINT `CandidateRegistration_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `CandidateRegistration` ADD CONSTRAINT `CandidateRegistration_subProjectId_fkey` FOREIGN KEY (`subProjectId`) REFERENCES `SubProject`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `CandidateRegistration` ADD CONSTRAINT `CandidateRegistration_designationId_fkey` FOREIGN KEY (`designationId`) REFERENCES `Designation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
