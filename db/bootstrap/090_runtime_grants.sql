-- Only for the new production Compose volume initialized by the MySQL entrypoint.
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'catalog_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON contentlab.* TO 'catalog_app'@'%';
