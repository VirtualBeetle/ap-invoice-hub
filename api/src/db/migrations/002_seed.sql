-- Demo data: two companies in the group, each with its own users and suppliers.
INSERT INTO tenants (code, name) VALUES ('WFS-IE', 'Group Fire Safety Ireland'), ('WSEC-UK', 'Group Security UK');

INSERT INTO users (tenant_id, name, role, approval_limit) VALUES
 (1, 'Aoife (AP clerk)',        'CLERK',    0),
 (1, 'Brian (Finance manager)', 'APPROVER', 10000),
 (1, 'Ciara (Finance director)','ADMIN',    250000),
 (2, 'Dev (AP clerk)',          'CLERK',    0),
 (2, 'Emma (Approver)',         'APPROVER', 5000);

INSERT INTO suppliers (tenant_id, name, vat_number) VALUES
 (1, 'Midlands Extinguisher Supplies Ltd', 'IE1234567T'),
 (1, 'Shannon Alarm Components',           'IE7654321W'),
 (1, 'Athlone Van Hire',                   'IE5550001K'),
 (2, 'Northern Cable & Wire',              'GB123456789'),
 (2, 'Leeds Sprinkler Parts',              'GB987654321');
