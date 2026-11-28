-- Multi-tenant AP schema. Every business table carries tenant_id.
CREATE TABLE tenants (
    id         INT IDENTITY PRIMARY KEY,
    code       NVARCHAR(20)  NOT NULL UNIQUE,
    name       NVARCHAR(120) NOT NULL
);

CREATE TABLE users (
    id             INT IDENTITY PRIMARY KEY,
    tenant_id      INT           NOT NULL REFERENCES tenants(id),
    name           NVARCHAR(120) NOT NULL,
    role           NVARCHAR(16)  NOT NULL CHECK (role IN ('CLERK', 'APPROVER', 'ADMIN')),
    approval_limit DECIMAL(18,2) NOT NULL DEFAULT 0
);
CREATE INDEX ix_users_tenant ON users(tenant_id);

CREATE TABLE suppliers (
    id         INT IDENTITY PRIMARY KEY,
    tenant_id  INT           NOT NULL REFERENCES tenants(id),
    name       NVARCHAR(120) NOT NULL,
    vat_number NVARCHAR(30)  NULL,
    CONSTRAINT uq_supplier_name UNIQUE (tenant_id, name)
);

CREATE TABLE invoices (
    id               INT IDENTITY PRIMARY KEY,
    tenant_id        INT            NOT NULL REFERENCES tenants(id),
    supplier_id      INT            NOT NULL REFERENCES suppliers(id),
    invoice_number   NVARCHAR(50)   NOT NULL,
    invoice_date     DATE           NOT NULL,
    due_date         DATE           NULL,
    currency         CHAR(3)        NOT NULL DEFAULT 'EUR',
    net_amount       DECIMAL(18,2)  NOT NULL,
    vat_amount       DECIMAL(18,2)  NOT NULL,
    gross_amount     DECIMAL(18,2)  NOT NULL,
    status           NVARCHAR(16)   NOT NULL DEFAULT 'DRAFT'
                     CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'EXPORTED')),
    notes            NVARCHAR(1000) NULL,
    rejection_reason NVARCHAR(500)  NULL,
    created_by       INT            NOT NULL REFERENCES users(id),
    approved_by      INT            NULL REFERENCES users(id),
    version          INT            NOT NULL DEFAULT 0,
    created_at       DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at       DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    -- the same supplier invoice cannot be entered twice
    CONSTRAINT uq_invoice_per_supplier UNIQUE (tenant_id, supplier_id, invoice_number),
    CONSTRAINT ck_amounts CHECK (ABS(net_amount + vat_amount - gross_amount) < 0.01)
);
CREATE INDEX ix_invoices_tenant_status ON invoices(tenant_id, status);

-- Append-only audit trail: the API only ever INSERTs here.
CREATE TABLE audit_log (
    id        BIGINT IDENTITY PRIMARY KEY,
    tenant_id INT            NOT NULL REFERENCES tenants(id),
    entity    NVARCHAR(20)   NOT NULL,
    entity_id INT            NOT NULL,
    action    NVARCHAR(30)   NOT NULL,
    user_id   INT            NOT NULL REFERENCES users(id),
    details   NVARCHAR(MAX)  NULL,
    at        DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
);
CREATE INDEX ix_audit_entity ON audit_log(tenant_id, entity, entity_id);
