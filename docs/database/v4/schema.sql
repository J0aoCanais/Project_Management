CREATE TABLE role (
	id	 BIGSERIAL,
	name VARCHAR(512) NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE users (
	id		 BIGSERIAL,
	username	 VARCHAR(512) NOT NULL,
	email	 VARCHAR(512) NOT NULL,
	password_hash VARCHAR(512) NOT NULL,
	access_level	 VARCHAR(512) NOT NULL,
	last_login	 TIMESTAMP,
	PRIMARY KEY(id)
);

CREATE TABLE audit_log (
	id	 BIGSERIAL,
	action	 VARCHAR(512) NOT NULL,
	created_at TIMESTAMP NOT NULL,
	contact_id BIGINT NOT NULL,
	users_id	 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE investor_profile (
	id		 BIGSERIAL,
	type		 VARCHAR(512) NOT NULL,
	available_capital FLOAT(8),
	risk_profile	 VARCHAR(512),
	min_amount	 FLOAT(8),
	max_amount	 FLOAT(8),
	preferred_zones	 TEXT,
	preferred_terms	 TEXT,
	notes		 VARCHAR(512),
	relation_status	 VARCHAR(512) NOT NULL,
	deleted_at	 TIMESTAMP,
	contact_id	 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE contact (
	id		 BIGSERIAL,
	name		 VARCHAR(512) NOT NULL,
	email		 VARCHAR(512),
	phone_number	 VARCHAR(512),
	address	 TEXT,
	company_name	 VARCHAR(512),
	notes		 VARCHAR(512),
	nif		 VARCHAR(512),
	consent_given	 BOOL,
	consent_date	 TIMESTAMP,
	consent_channel VARCHAR(512),
	deleted_at	 TIMESTAMP,
	PRIMARY KEY(id)
);

CREATE TABLE zone (
	id	 BIGSERIAL,
	name VARCHAR(512) NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE lead (
	id		 BIGSERIAL,
	status	 VARCHAR(512) NOT NULL,
	message	 TEXT,
	discard_reason TEXT,
	created_at	 TIMESTAMP NOT NULL,
	contact_id	 BIGINT NOT NULL,
	lead_source_id BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE contact_log (
	id		 BIGSERIAL,
	channel	 VARCHAR(512) NOT NULL,
	responsible	 VARCHAR(512) NOT NULL,
	result	 VARCHAR(512) NOT NULL,
	notes	 TEXT,
	contacted_at TIMESTAMP NOT NULL,
	lead_id	 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE lead_source (
	id	 BIGSERIAL,
	name	 VARCHAR(512) NOT NULL,
	is_active BOOL NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE property (
	id			 BIGSERIAL,
	sale_motive	 VARCHAR(512) NOT NULL,
	contact_owns	 BOOL NOT NULL,
	property_type	 VARCHAR(512) NOT NULL,
	source_url		 TEXT,
	address		 VARCHAR(512),
	typology		 VARCHAR(512),
	area_m2		 NUMERIC(8,2),
	asking_price	 NUMERIC(8,2),
	vvr		 NUMERIC(8,2),
	profit		 NUMERIC(8,2),
	max_proposal	 NUMERIC(8,2),
	first_proposal	 NUMERIC(8,2),
	visit_date		 TIMESTAMP,
	notes		 TEXT,
	admin_location	 VARCHAR(512),
	property_condition	 VARCHAR(512),
	construction_year	 INTEGER,
	matricial_article	 VARCHAR(512),
	predial_description TEXT,
	usage_license	 VARCHAR(512),
	energy_certificate	 VARCHAR(512),
	district		 VARCHAR(512),
	listed_with_agency	 BOOL,
	advertised_online	 BOOL,
	deleted_at		 TIMESTAMP,
	lead_id		 BIGINT NOT NULL,
	zone_id		 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE opportunity (
	id			 BIGSERIAL,
	imt			 NUMERIC(8,2),
	stamp_tax			 NUMERIC(8,2),
	registry_costs		 NUMERIC(8,2),
	irc			 INTEGER,
	commission_percentage	 NUMERIC(8,2),
	commission_vat_percentage	 NUMERIC(8,2),
	purchase_price		 NUMERIC(8,2),
	work_cost			 NUMERIC(8,2),
	expected_sale_price	 NUMERIC(8,2),
	term_months		 INTEGER,
	active_investor_percentage INTEGER,
	passive_investor_profile	 TEXT,
	passive_investor_tax	 INTEGER,
	notes			 VARCHAR(512),
	last_activity_at		 TIMESTAMP,
	phase_entered_at		 TIMESTAMP,
	converted_at		 TIMESTAMP,
	deleted_at		 TIMESTAMP,
	code			 VARCHAR(512),
	phase_id			 BIGINT NOT NULL,
	property_id		 BIGINT NOT NULL,
	contact_id		 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE acquisition_cost (
	id		 BIGSERIAL,
	name		 VARCHAR(512) NOT NULL,
	cost		 NUMERIC(8,2) NOT NULL,
	opportunity_id BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE task (
	id		 BIGSERIAL,
	title	 VARCHAR(512) NOT NULL,
	description	 TEXT,
	due_date	 TIMESTAMP NOT NULL,
	status	 VARCHAR(512) NOT NULL,
	completed_at TIMESTAMP NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE phase (
	id		 BIGSERIAL,
	name		 VARCHAR(512) NOT NULL,
	position	 INTEGER NOT NULL,
	max_days_stalled INTEGER,
	PRIMARY KEY(id)
);

CREATE TABLE phase_history (
	id	 BIGSERIAL,
	changed_at TIMESTAMP NOT NULL,
	note	 TEXT,
	phase_id	 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE operation (
	id			 BIGSERIAL,
	imt			 NUMERIC(8,2),
	stamp_tax		 NUMERIC(8,2),
	registry_costs		 NUMERIC(8,2),
	irc			 INTEGER,
	commission_percentage	 NUMERIC(8,2),
	commission_vat_percentage NUMERIC(8,2),
	code			 VARCHAR(512) NOT NULL,
	real_purchase_price	 NUMERIC(8,2) NOT NULL,
	advertised_price		 NUMERIC(8,2),
	final_sale_price		 NUMERIC(8,2),
	sale_deed_date		 DATE,
	last_activity_at		 TIMESTAMP,
	phase_entered_at		 TIMESTAMP,
	deleted_at		 TIMESTAMP,
	property_id		 BIGINT NOT NULL,
	opportunity_id		 BIGINT NOT NULL,
	phase_id			 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE activity_log (
	id		 BIGSERIAL,
	type		 VARCHAR(512) NOT NULL,
	created_at	 TIMESTAMP NOT NULL,
	opportunity_id BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE document (
	id		 BIGSERIAL,
	name	 VARCHAR(512) NOT NULL,
	type	 VARCHAR(512) NOT NULL,
	file_type	 VARCHAR(512),
	file_size	 INTEGER,
	file_hash	 VARCHAR(512),
	photo_stage VARCHAR(512),
	expiry_date DATE,
	PRIMARY KEY(id)
);

CREATE TABLE investment (
	id			 BIGSERIAL,
	committed_value		 FLOAT(8),
	participation_percentage FLOAT(8),
	return_type		 VARCHAR(512),
	return_rate		 FLOAT(8),
	agreement_date		 DATE,
	profit_division		 INTEGER NOT NULL,
	contact_id		 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE construction_work (
	id		 BIGSERIAL,
	name		 VARCHAR(512) NOT NULL,
	state		 VARCHAR(512) NOT NULL,
	planned_start_date DATE,
	planned_end_date	 DATE,
	real_start_date	 DATE,
	real_end_date	 DATE,
	notes		 TEXT,
	archived_at	 TIMESTAMP,
	operation_id	 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE construction_budget_item (
	id			 BIGSERIAL,
	category_name	 VARCHAR(512) NOT NULL,
	budgeted_value	 FLOAT(8),
	contracted_value	 FLOAT(8),
	executed_value	 FLOAT(8),
	invoiced_value	 FLOAT(8),
	paid_value		 FLOAT(8),
	planned_start_date	 DATE,
	planned_end_date	 DATE,
	real_start_date	 DATE,
	real_end_date	 DATE,
	completion_percentage INTEGER,
	contact_id		 BIGINT NOT NULL,
	construction_work_id	 BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE financial_movement (
	id			 BIGSERIAL,
	type		 VARCHAR(512) NOT NULL,
	amount		 FLOAT(8) NOT NULL,
	expected_date	 DATE,
	effective_date	 DATE,
	notes		 TEXT,
	status		 VARCHAR(512),
	movement_category_id BIGINT NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE movement_category (
	id		 BIGSERIAL,
	name	 VARCHAR(512) NOT NULL,
	description VARCHAR(512) NOT NULL,
	PRIMARY KEY(id)
);

CREATE TABLE financing (
	id	 BIGSERIAL,
	name	 VARCHAR(512) NOT NULL,
	amount FLOAT(8),
	PRIMARY KEY(id)
);

CREATE TABLE activity_log_operation (
	activity_log_id BIGINT,
	operation_id	 BIGINT NOT NULL,
	PRIMARY KEY(activity_log_id)
);

CREATE TABLE contact_operation (
	contact_id	 BIGINT NOT NULL,
	operation_id BIGINT,
	PRIMARY KEY(operation_id)
);

CREATE TABLE document_financial_movement (
	document_id		 BIGINT,
	financial_movement_id BIGINT NOT NULL,
	PRIMARY KEY(document_id)
);

CREATE TABLE construction_budget_item_financial_movement (
	construction_budget_item_id BIGINT NOT NULL,
	financial_movement_id	 BIGINT,
	PRIMARY KEY(financial_movement_id)
);

CREATE TABLE operation_financial_movement (
	operation_id		 BIGINT NOT NULL,
	financial_movement_id BIGINT,
	PRIMARY KEY(financial_movement_id)
);

CREATE TABLE financial_movement_investment (
	financial_movement_id BIGINT,
	investment_id	 BIGINT NOT NULL,
	PRIMARY KEY(financial_movement_id)
);

CREATE TABLE financial_movement_financing (
	financial_movement_id BIGINT,
	financing_id		 BIGINT NOT NULL,
	PRIMARY KEY(financial_movement_id)
);

CREATE TABLE document_investment (
	document_id	 BIGINT,
	investment_id BIGINT NOT NULL,
	PRIMARY KEY(document_id)
);

CREATE TABLE operation_investment (
	operation_id	 BIGINT,
	investment_id BIGINT NOT NULL,
	PRIMARY KEY(operation_id)
);

CREATE TABLE construction_budget_item_document (
	construction_budget_item_id BIGINT NOT NULL,
	document_id		 BIGINT,
	PRIMARY KEY(document_id)
);

CREATE TABLE construction_work_document (
	construction_work_id BIGINT NOT NULL,
	document_id		 BIGINT,
	PRIMARY KEY(document_id)
);

CREATE TABLE document_contact (
	document_id BIGINT,
	contact_id	 BIGINT NOT NULL,
	PRIMARY KEY(document_id)
);

CREATE TABLE property_document (
	property_id BIGINT NOT NULL,
	document_id BIGINT,
	PRIMARY KEY(document_id)
);

CREATE TABLE opportunity_document (
	opportunity_id BIGINT NOT NULL,
	document_id	 BIGINT,
	PRIMARY KEY(document_id)
);

CREATE TABLE operation_document (
	operation_id BIGINT NOT NULL,
	document_id	 BIGINT,
	PRIMARY KEY(document_id)
);

CREATE TABLE phase_history_operation (
	phase_history_id BIGINT,
	operation_id	 BIGINT NOT NULL,
	PRIMARY KEY(phase_history_id)
);

CREATE TABLE opportunity_phase_history (
	opportunity_id	 BIGINT NOT NULL,
	phase_history_id BIGINT,
	PRIMARY KEY(phase_history_id)
);

CREATE TABLE opportunity_lead (
	opportunity_id BIGINT,
	lead_id	 BIGINT NOT NULL,
	PRIMARY KEY(opportunity_id)
);

CREATE TABLE task_opportunity (
	task_id	 BIGINT,
	opportunity_id BIGINT,
	PRIMARY KEY(task_id,opportunity_id)
);

CREATE TABLE task_lead (
	task_id BIGINT,
	lead_id BIGINT NOT NULL,
	PRIMARY KEY(task_id)
);

CREATE TABLE contact_lead (
	contact_id BIGINT NOT NULL,
	lead_id	 BIGINT,
	PRIMARY KEY(lead_id)
);

CREATE TABLE contact_zone (
	contact_id BIGINT,
	zone_id	 BIGINT NOT NULL,
	PRIMARY KEY(contact_id)
);

CREATE TABLE contact_role (
	contact_id BIGINT,
	role_id	 BIGINT,
	PRIMARY KEY(contact_id,role_id)
);

CREATE TABLE users_contact (
	users_id	 BIGINT,
	contact_id BIGINT NOT NULL,
	PRIMARY KEY(users_id)
);

ALTER TABLE role ADD UNIQUE (name);
ALTER TABLE users ADD UNIQUE (username, email);
ALTER TABLE audit_log ADD CONSTRAINT audit_log_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE audit_log ADD CONSTRAINT audit_log_fk2 FOREIGN KEY (users_id) REFERENCES users(id);
ALTER TABLE investor_profile ADD UNIQUE (contact_id);
ALTER TABLE investor_profile ADD CONSTRAINT investor_profile_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE zone ADD UNIQUE (name);
ALTER TABLE lead ADD CONSTRAINT lead_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE lead ADD CONSTRAINT lead_fk2 FOREIGN KEY (lead_source_id) REFERENCES lead_source(id);
ALTER TABLE contact_log ADD CONSTRAINT contact_log_fk1 FOREIGN KEY (lead_id) REFERENCES lead(id);
ALTER TABLE lead_source ADD UNIQUE (name);
ALTER TABLE property ADD UNIQUE (lead_id);
ALTER TABLE property ADD CONSTRAINT property_fk1 FOREIGN KEY (lead_id) REFERENCES lead(id);
ALTER TABLE property ADD CONSTRAINT property_fk2 FOREIGN KEY (zone_id) REFERENCES zone(id);
ALTER TABLE opportunity ADD UNIQUE (property_id);
ALTER TABLE opportunity ADD CONSTRAINT opportunity_fk1 FOREIGN KEY (phase_id) REFERENCES phase(id);
ALTER TABLE opportunity ADD CONSTRAINT opportunity_fk2 FOREIGN KEY (property_id) REFERENCES property(id);
ALTER TABLE opportunity ADD CONSTRAINT opportunity_fk3 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE acquisition_cost ADD CONSTRAINT acquisition_cost_fk1 FOREIGN KEY (opportunity_id) REFERENCES opportunity(id);
ALTER TABLE phase_history ADD CONSTRAINT phase_history_fk1 FOREIGN KEY (phase_id) REFERENCES phase(id);
ALTER TABLE operation ADD UNIQUE (code, opportunity_id);
ALTER TABLE operation ADD CONSTRAINT operation_fk1 FOREIGN KEY (property_id) REFERENCES property(id);
ALTER TABLE operation ADD CONSTRAINT operation_fk2 FOREIGN KEY (opportunity_id) REFERENCES opportunity(id);
ALTER TABLE operation ADD CONSTRAINT operation_fk3 FOREIGN KEY (phase_id) REFERENCES phase(id);
ALTER TABLE activity_log ADD CONSTRAINT activity_log_fk1 FOREIGN KEY (opportunity_id) REFERENCES opportunity(id);
ALTER TABLE investment ADD CONSTRAINT investment_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE construction_work ADD CONSTRAINT construction_work_fk1 FOREIGN KEY (operation_id) REFERENCES operation(id);
ALTER TABLE construction_budget_item ADD CONSTRAINT construction_budget_item_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE construction_budget_item ADD CONSTRAINT construction_budget_item_fk2 FOREIGN KEY (construction_work_id) REFERENCES construction_work(id);
ALTER TABLE financial_movement ADD CONSTRAINT financial_movement_fk1 FOREIGN KEY (movement_category_id) REFERENCES movement_category(id);
ALTER TABLE activity_log_operation ADD CONSTRAINT activity_log_operation_fk1 FOREIGN KEY (activity_log_id) REFERENCES activity_log(id);
ALTER TABLE activity_log_operation ADD CONSTRAINT activity_log_operation_fk2 FOREIGN KEY (operation_id) REFERENCES operation(id);
ALTER TABLE contact_operation ADD CONSTRAINT contact_operation_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE contact_operation ADD CONSTRAINT contact_operation_fk2 FOREIGN KEY (operation_id) REFERENCES operation(id);
ALTER TABLE document_financial_movement ADD CONSTRAINT document_financial_movement_fk1 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE document_financial_movement ADD CONSTRAINT document_financial_movement_fk2 FOREIGN KEY (financial_movement_id) REFERENCES financial_movement(id);
ALTER TABLE construction_budget_item_financial_movement ADD CONSTRAINT construction_budget_item_financial_movement_fk1 FOREIGN KEY (construction_budget_item_id) REFERENCES construction_budget_item(id);
ALTER TABLE construction_budget_item_financial_movement ADD CONSTRAINT construction_budget_item_financial_movement_fk2 FOREIGN KEY (financial_movement_id) REFERENCES financial_movement(id);
ALTER TABLE operation_financial_movement ADD CONSTRAINT operation_financial_movement_fk1 FOREIGN KEY (operation_id) REFERENCES operation(id);
ALTER TABLE operation_financial_movement ADD CONSTRAINT operation_financial_movement_fk2 FOREIGN KEY (financial_movement_id) REFERENCES financial_movement(id);
ALTER TABLE financial_movement_investment ADD CONSTRAINT financial_movement_investment_fk1 FOREIGN KEY (financial_movement_id) REFERENCES financial_movement(id);
ALTER TABLE financial_movement_investment ADD CONSTRAINT financial_movement_investment_fk2 FOREIGN KEY (investment_id) REFERENCES investment(id);
ALTER TABLE financial_movement_financing ADD CONSTRAINT financial_movement_financing_fk1 FOREIGN KEY (financial_movement_id) REFERENCES financial_movement(id);
ALTER TABLE financial_movement_financing ADD CONSTRAINT financial_movement_financing_fk2 FOREIGN KEY (financing_id) REFERENCES financing(id);
ALTER TABLE document_investment ADD CONSTRAINT document_investment_fk1 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE document_investment ADD CONSTRAINT document_investment_fk2 FOREIGN KEY (investment_id) REFERENCES investment(id);
ALTER TABLE operation_investment ADD UNIQUE (investment_id);
ALTER TABLE operation_investment ADD CONSTRAINT operation_investment_fk1 FOREIGN KEY (operation_id) REFERENCES operation(id);
ALTER TABLE operation_investment ADD CONSTRAINT operation_investment_fk2 FOREIGN KEY (investment_id) REFERENCES investment(id);
ALTER TABLE construction_budget_item_document ADD CONSTRAINT construction_budget_item_document_fk1 FOREIGN KEY (construction_budget_item_id) REFERENCES construction_budget_item(id);
ALTER TABLE construction_budget_item_document ADD CONSTRAINT construction_budget_item_document_fk2 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE construction_work_document ADD CONSTRAINT construction_work_document_fk1 FOREIGN KEY (construction_work_id) REFERENCES construction_work(id);
ALTER TABLE construction_work_document ADD CONSTRAINT construction_work_document_fk2 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE document_contact ADD CONSTRAINT document_contact_fk1 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE document_contact ADD CONSTRAINT document_contact_fk2 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE property_document ADD CONSTRAINT property_document_fk1 FOREIGN KEY (property_id) REFERENCES property(id);
ALTER TABLE property_document ADD CONSTRAINT property_document_fk2 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE opportunity_document ADD CONSTRAINT opportunity_document_fk1 FOREIGN KEY (opportunity_id) REFERENCES opportunity(id);
ALTER TABLE opportunity_document ADD CONSTRAINT opportunity_document_fk2 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE operation_document ADD CONSTRAINT operation_document_fk1 FOREIGN KEY (operation_id) REFERENCES operation(id);
ALTER TABLE operation_document ADD CONSTRAINT operation_document_fk2 FOREIGN KEY (document_id) REFERENCES document(id);
ALTER TABLE phase_history_operation ADD CONSTRAINT phase_history_operation_fk1 FOREIGN KEY (phase_history_id) REFERENCES phase_history(id);
ALTER TABLE phase_history_operation ADD CONSTRAINT phase_history_operation_fk2 FOREIGN KEY (operation_id) REFERENCES operation(id);
ALTER TABLE opportunity_phase_history ADD CONSTRAINT opportunity_phase_history_fk1 FOREIGN KEY (opportunity_id) REFERENCES opportunity(id);
ALTER TABLE opportunity_phase_history ADD CONSTRAINT opportunity_phase_history_fk2 FOREIGN KEY (phase_history_id) REFERENCES phase_history(id);
ALTER TABLE opportunity_lead ADD UNIQUE (lead_id);
ALTER TABLE opportunity_lead ADD CONSTRAINT opportunity_lead_fk1 FOREIGN KEY (opportunity_id) REFERENCES opportunity(id);
ALTER TABLE opportunity_lead ADD CONSTRAINT opportunity_lead_fk2 FOREIGN KEY (lead_id) REFERENCES lead(id);
ALTER TABLE task_opportunity ADD CONSTRAINT task_opportunity_fk1 FOREIGN KEY (task_id) REFERENCES task(id);
ALTER TABLE task_opportunity ADD CONSTRAINT task_opportunity_fk2 FOREIGN KEY (opportunity_id) REFERENCES opportunity(id);
ALTER TABLE task_lead ADD CONSTRAINT task_lead_fk1 FOREIGN KEY (task_id) REFERENCES task(id);
ALTER TABLE task_lead ADD CONSTRAINT task_lead_fk2 FOREIGN KEY (lead_id) REFERENCES lead(id);
ALTER TABLE contact_lead ADD CONSTRAINT contact_lead_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE contact_lead ADD CONSTRAINT contact_lead_fk2 FOREIGN KEY (lead_id) REFERENCES lead(id);
ALTER TABLE contact_zone ADD CONSTRAINT contact_zone_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE contact_zone ADD CONSTRAINT contact_zone_fk2 FOREIGN KEY (zone_id) REFERENCES zone(id);
ALTER TABLE contact_role ADD CONSTRAINT contact_role_fk1 FOREIGN KEY (contact_id) REFERENCES contact(id);
ALTER TABLE contact_role ADD CONSTRAINT contact_role_fk2 FOREIGN KEY (role_id) REFERENCES role(id);
ALTER TABLE users_contact ADD UNIQUE (contact_id);
ALTER TABLE users_contact ADD CONSTRAINT users_contact_fk1 FOREIGN KEY (users_id) REFERENCES users(id);
ALTER TABLE users_contact ADD CONSTRAINT users_contact_fk2 FOREIGN KEY (contact_id) REFERENCES contact(id);