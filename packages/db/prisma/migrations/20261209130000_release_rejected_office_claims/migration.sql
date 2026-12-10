-- A rejected application no longer holds its office: free offices still claimed by applications rejected earlier.
DELETE `c` FROM `JobOfficeClaim` AS `c`
INNER JOIN `JobApplication` AS `a` ON `a`.`id` = `c`.`applicationId`
WHERE `a`.`status` = 'REJECTED';
