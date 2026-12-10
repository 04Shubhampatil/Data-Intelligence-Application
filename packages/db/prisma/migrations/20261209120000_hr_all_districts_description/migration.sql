UPDATE `Role`
SET `description` = 'Review job applications across all districts', `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `name` = 'HR';

DELETE FROM `UserDistrictAssignment`
WHERE `userId` IN (
  SELECT u.`id`
  FROM `User` u
  INNER JOIN `Role` r ON r.`id` = u.`roleId`
  WHERE r.`name` = 'HR'
);
