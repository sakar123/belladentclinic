using ClinicApi.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using System.Collections.Generic;

namespace ClinicApi.Data
{
    /// <summary>
    /// Database context for the Dental Clinic application.
    /// </summary>
    public class DentalClinicContext : DbContext
    {
        /// <summary>
        /// Constructor that receives database configuration options from dependency injection.
        /// </summary>
        public DentalClinicContext(DbContextOptions<DentalClinicContext> options)
            : base(options) { }


        // DbSets represent database tables. Each DbSet allows you to query and save instances of the entity type.
        // Entity Framework will automatically pick up configurations from IEntityTypeConfiguration classes.
        
        public DbSet<Role> Role { get; set; }
        public DbSet<Specialty> Specialty { get; set; }
        public DbSet<Person> Person { get; set; }
        public DbSet<Staff> Staff { get; set; }
        public DbSet<Patient> Patient { get; set; }
        public DbSet<Appointment> Appointment { get; set; }
        public DbSet<AppointmentStatus> AppointmentStatus { get; set; }
        public DbSet<ToothStatus> ToothStatus { get; set; }
        public DbSet<Billing> Billing { get; set; }
        public DbSet<BillingLineItem> BillingLineItem { get; set; }
        public DbSet<Tooth> Tooth { get; set; }
        public DbSet<Document> Document { get; set; }
        public DbSet<DocumentType> DocumentType { get; set; }
        public DbSet<Payment> Payment { get; set; }
        public DbSet<DiscountType> DiscountType { get; set; }
        public DbSet<SaleItem> SaleItem { get; set; }
        public DbSet<Treatment> Treatment { get; set; }
        public DbSet<Service> Service { get; set; }
        public DbSet<SurfacePricingTier> SurfacePricingTier { get; set; }
        public DbSet<Prescription> Prescription { get; set; }
        public DbSet<ClinicSetting> ClinicSetting { get; set; }

        // Dental Odontogram and Perio DbSets
        public DbSet<TreatmentToothSurface> TreatmentToothSurface { get; set; }
        public DbSet<PerioStatus> PerioStatus { get; set; }
        public DbSet<PerioMeasurement> PerioMeasurement { get; set; }
        public DbSet<PatientOdontogramSnapshot> PatientOdontogramSnapshot { get; set; }
        public DbSet<OdontogramToothState> OdontogramToothState { get; set; }
        public DbSet<OdontogramPlanItem> OdontogramPlanItem { get; set; }
        public DbSet<OdontogramAuditEvent> OdontogramAuditEvent { get; set; }

        // Notification-related DbSets
        public DbSet<PersonContactMethod> PersonContactMethod { get; set; }
        public DbSet<NotificationTopic> NotificationTopic { get; set; }
        public DbSet<PersonNotificationPreference> PersonNotificationPreference { get; set; }
        public DbSet<NotificationTemplate> NotificationTemplate { get; set; }
        public DbSet<NotificationCampaign> NotificationCampaign { get; set; }
        public DbSet<Notification> Notification { get; set; }
        public DbSet<NotificationRecipient> NotificationRecipient { get; set; }
        public DbSet<NotificationProviderEvent> NotificationProviderEvent { get; set; }
        public DbSet<PersonChannelSuppression> PersonChannelSuppression { get; set; }

        /// <summary>
        /// This method configures the database schema and relationships between entities.
        /// It's called by Entity Framework when creating the database model.
        /// </summary>
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            
            // Database stores these as TEXT columns. No enum mapping required.

            // === GLOBAL CONFIGURATIONS ===
            
            // Loop through all entity types in the model
            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                // Convert all table names to lowercase for PostgreSQL naming convention
                var tbl = entityType.GetTableName();
                if (!string.IsNullOrEmpty(tbl))
                {
                    entityType.SetTableName(tbl!.ToLower());
                }
                
                // For all entities that inherit from BaseEntity, configure automatic UUID generation
                // This means every new record will automatically get a unique ID without you having to set it manually
                if (typeof(BaseEntity).IsAssignableFrom(entityType.ClrType))
                {
                    modelBuilder.Entity(entityType.ClrType)
                        .Property(nameof(BaseEntity.id))
                        .HasDefaultValueSql("uuid_generate_v4()"); // PostgreSQL function to generate UUIDs
                }
            }

            // Force all DateTime writes to use UTC to satisfy PostgreSQL TIMESTAMPTZ
            // and avoid Npgsql "Kind=Unspecified" errors.
            var dateTimeConverter = new ValueConverter<DateTime, DateTime>(
                v => v.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(v, DateTimeKind.Utc) : v.ToUniversalTime(),
                v => DateTime.SpecifyKind(v, DateTimeKind.Utc)
            );
            var nullableDateTimeConverter = new ValueConverter<DateTime?, DateTime?>(
                v => v.HasValue
                    ? (v.Value.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v.Value.ToUniversalTime())
                    : v,
                v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v
            );

            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                // Skip shared-type entities (e.g., many-to-many join tables using Dictionary<string, object>)
                if (entityType.ClrType == typeof(System.Collections.Generic.Dictionary<string, object>))
                {
                    continue;
                }
                var entity = modelBuilder.Entity(entityType.ClrType);
                foreach (var property in entityType.GetProperties())
                {
                    if (property.ClrType == typeof(DateTime))
                    {
                        entity.Property(property.Name).HasConversion(dateTimeConverter);
                    }
                    else if (property.ClrType == typeof(DateTime?))
                    {
                        entity.Property(property.Name).HasConversion(nullableDateTimeConverter);
                    }
                }
            }

            // Override specific table names that use snake_case in the database
            modelBuilder.Entity<AppointmentStatus>().ToTable("appointment_status");
            modelBuilder.Entity<ToothStatus>().ToTable("tooth_status");
            modelBuilder.Entity<BillingLineItem>().ToTable("billing_line_item");
            modelBuilder.Entity<ServiceToothScope>().ToTable("service_tooth_scope");
            modelBuilder.Entity<DocumentType>().ToTable("document_type");
            modelBuilder.Entity<DiscountType>().ToTable("discount_type");
            modelBuilder.Entity<SaleItem>().ToTable("sale_item");
            modelBuilder.Entity<PatientOdontogramSnapshot>().ToTable("patient_odontogram_snapshot");
            modelBuilder.Entity<OdontogramToothState>().ToTable("odontogram_tooth_state");
            modelBuilder.Entity<OdontogramPlanItem>().ToTable("odontogram_plan_item");
            modelBuilder.Entity<OdontogramAuditEvent>().ToTable("odontogram_audit_event");
            modelBuilder.Entity<ClinicSetting>().ToTable("clinic_setting");

            // Notification-related table name overrides
            modelBuilder.Entity<PersonContactMethod>().ToTable("person_contact_method");
            modelBuilder.Entity<NotificationTopic>().ToTable("notification_topic");
            modelBuilder.Entity<PersonNotificationPreference>().ToTable("person_notification_preference");
            modelBuilder.Entity<NotificationTemplate>().ToTable("notification_template");
            modelBuilder.Entity<NotificationCampaign>().ToTable("notification_campaign");
            modelBuilder.Entity<NotificationRecipient>().ToTable("notification_recipient");
            modelBuilder.Entity<NotificationProviderEvent>().ToTable("notification_provider_event");
            modelBuilder.Entity<PersonChannelSuppression>().ToTable("person_channel_suppression");

            // Map known DATE columns explicitly (schema uses DATE, not TIMESTAMPTZ)
            modelBuilder.Entity<Person>().Property(p => p.date_of_birth).HasColumnType("date");
            modelBuilder.Entity<Billing>().Property(p => p.issue_date).HasColumnType("date");
            modelBuilder.Entity<Billing>().Property(p => p.due_date).HasColumnType("date");

            // No enum conversions necessary; properties are strings.
            
            // === ONE-TO-ONE RELATIONSHIPS ===
            // These configurations establish one-to-one relationships between entities
            
            // Staff has one Person record (CASCADE DELETE: deleting Person will delete Staff)
            modelBuilder.Entity<Staff>()
                .HasOne(s => s.person)
                .WithOne()
                .HasForeignKey<Staff>(s => s.person_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // Patient has one Person record (CASCADE DELETE: deleting Person will delete Patient)
            modelBuilder.Entity<Patient>()
                .HasOne(p => p.Person)
                .WithOne()
                .HasForeignKey<Patient>(p => p.person_id)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<PatientOdontogramSnapshot>()
                .HasOne(s => s.patient)
                .WithOne()
                .HasForeignKey<PatientOdontogramSnapshot>(s => s.patient_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // === UNIQUE CONSTRAINTS ===
            // Ensure that certain combinations of fields are unique across the table
            
            // Each patient can only have one record per tooth number (prevents duplicate tooth entries)
            modelBuilder.Entity<Tooth>()
                .HasIndex(t => new { t.patient_id, t.tooth_number })
                .IsUnique();

            modelBuilder.Entity<PatientOdontogramSnapshot>()
                .HasIndex(s => s.patient_id)
                .IsUnique();

            modelBuilder.Entity<ClinicSetting>()
                .HasIndex(s => s.setting_key)
                .IsUnique();

            modelBuilder.Entity<ClinicSetting>()
                .Property(s => s.setting_key)
                .HasMaxLength(80)
                .HasDefaultValue("default");

            modelBuilder.Entity<ClinicSetting>()
                .Property(s => s.date_calendar)
                .HasMaxLength(40)
                .HasDefaultValue("bikram-sambat");

            modelBuilder.Entity<ClinicSetting>()
                .Property(s => s.time_zone_id)
                .HasMaxLength(80)
                .HasDefaultValue(Models.AppSettings.ClinicSettings.DefaultTimeZoneId);

            modelBuilder.Entity<ClinicSetting>()
                .Property(s => s.created_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<ClinicSetting>()
                .Property(s => s.updated_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<PatientOdontogramSnapshot>()
                .Property(s => s.payload)
                .HasColumnType("jsonb");

            modelBuilder.Entity<PatientOdontogramSnapshot>()
                .Property(s => s.id)
                .HasDefaultValueSql("uuid_generate_v4()");

            modelBuilder.Entity<PatientOdontogramSnapshot>()
                .Property(s => s.source_version)
                .HasDefaultValue("react-advanced-odontogram");

            modelBuilder.Entity<PatientOdontogramSnapshot>()
                .Property(s => s.created_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<PatientOdontogramSnapshot>()
                .Property(s => s.updated_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<OdontogramToothState>()
                .HasIndex(s => new { s.patient_id, s.chart_kind, s.backend_tooth_number })
                .IsUnique();

            modelBuilder.Entity<OdontogramToothState>()
                .Property(s => s.id)
                .HasDefaultValueSql("uuid_generate_v4()");

            modelBuilder.Entity<OdontogramToothState>()
                .Property(s => s.state_json)
                .HasColumnType("jsonb");

            modelBuilder.Entity<OdontogramToothState>()
                .Property(s => s.created_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<OdontogramToothState>()
                .Property(s => s.updated_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<OdontogramToothState>()
                .HasOne(s => s.patient)
                .WithMany()
                .HasForeignKey(s => s.patient_id)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<OdontogramToothState>()
                .HasOne(s => s.tooth)
                .WithMany()
                .HasForeignKey(s => s.tooth_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<OdontogramPlanItem>()
                .Property(p => p.id)
                .HasDefaultValueSql("uuid_generate_v4()");

            modelBuilder.Entity<OdontogramPlanItem>()
                .Property(p => p.from_json)
                .HasColumnType("jsonb");

            modelBuilder.Entity<OdontogramPlanItem>()
                .Property(p => p.to_json)
                .HasColumnType("jsonb");

            modelBuilder.Entity<OdontogramPlanItem>()
                .Property(p => p.status)
                .HasDefaultValue("Draft");

            modelBuilder.Entity<OdontogramPlanItem>()
                .Property(p => p.created_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<OdontogramPlanItem>()
                .Property(p => p.updated_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<OdontogramPlanItem>()
                .HasOne(p => p.patient)
                .WithMany()
                .HasForeignKey(p => p.patient_id)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<OdontogramPlanItem>()
                .HasOne(p => p.appointment)
                .WithMany()
                .HasForeignKey(p => p.appointment_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<OdontogramPlanItem>()
                .HasOne(p => p.treatment)
                .WithMany()
                .HasForeignKey(p => p.treatment_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<OdontogramPlanItem>()
                .HasOne(p => p.proposed_service)
                .WithMany()
                .HasForeignKey(p => p.proposed_service_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<OdontogramAuditEvent>()
                .Property(e => e.id)
                .HasDefaultValueSql("uuid_generate_v4()");

            modelBuilder.Entity<OdontogramAuditEvent>()
                .Property(e => e.payload)
                .HasColumnType("jsonb");

            modelBuilder.Entity<OdontogramAuditEvent>()
                .Property(e => e.created_at)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            modelBuilder.Entity<OdontogramAuditEvent>()
                .HasOne(e => e.patient)
                .WithMany()
                .HasForeignKey(e => e.patient_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // === ONE-TO-MANY RELATIONSHIPS WITH RESTRICT DELETE ===
            // RESTRICT means you cannot delete the parent if child records exist
            // This prevents accidental data loss by forcing you to handle child records first
            
            // Document must have a DocumentType (RESTRICT: cannot delete DocumentType if Documents exist)
            modelBuilder.Entity<Document>()
                .HasOne(d => d.document_type)
                .WithMany(dt => dt.documents)
                .HasForeignKey(d => d.document_type_id)
                .OnDelete(DeleteBehavior.Restrict);
            
            // Billing belongs to a Patient (RESTRICT: cannot delete Patient if Billings exist)
            modelBuilder.Entity<Billing>()
                .HasOne(b => b.patient)
                .WithMany(p => p.billings)
                .HasForeignKey(b => b.patient_id)
                .OnDelete(DeleteBehavior.Restrict);
            
            // Treatment belongs to an Appointment (RESTRICT: cannot delete Appointment if Treatments exist)
            modelBuilder.Entity<Treatment>()
                .HasOne(t => t.appointment)
                .WithMany(a => a.treatments)
                .HasForeignKey(t => t.appointment_id)
                .OnDelete(DeleteBehavior.Restrict);
            
            // Treatment belongs to a Patient (RESTRICT: cannot delete Patient if Treatments exist)
            modelBuilder.Entity<Treatment>()
                .HasOne(t => t.patient)
                .WithMany(p => p.treatments)
                .HasForeignKey(t => t.patient_id)
                .OnDelete(DeleteBehavior.Restrict);
            
            // Treatment belongs to a Staff member (RESTRICT: cannot delete Staff if Treatments exist)
            modelBuilder.Entity<Treatment>()
                .HasOne(t => t.staff)
                .WithMany(s => s.treatments)
                .HasForeignKey(t => t.staff_id)
                .OnDelete(DeleteBehavior.Restrict);
            
            // Treatment uses a Service (RESTRICT: cannot delete Service if Treatments exist)
            modelBuilder.Entity<Treatment>()
                .HasOne(t => t.service)
                .WithMany(s => s.treatments)
                .HasForeignKey(t => t.service_id)
                .OnDelete(DeleteBehavior.Restrict);

            // Service optionally results in a ToothStatus when completed
            modelBuilder.Entity<Service>()
                .HasOne(s => s.resulting_tooth_status)
                .WithMany()
                .HasForeignKey(s => s.resulting_tooth_status_id)
                .OnDelete(DeleteBehavior.SetNull);

            // Treatment status default
            modelBuilder.Entity<Treatment>()
                .Property(t => t.status)
                .HasDefaultValue("Planned");

            // Treatment <-> Tooth many-to-many via join table treatment_tooth
            modelBuilder.Entity<Treatment>()
                .HasMany(t => t.teeth)
                .WithMany(t => t.treatments)
                .UsingEntity<Dictionary<string, object>>(
                    "treatment_tooth",
                    j => j
                        .HasOne<Tooth>()
                        .WithMany()
                        .HasForeignKey("tooth_id")
                        .OnDelete(DeleteBehavior.Cascade),
                    j => j
                        .HasOne<Treatment>()
                        .WithMany()
                        .HasForeignKey("treatment_id")
                        .OnDelete(DeleteBehavior.Cascade)
                );

            // Service -> ServiceToothScope one-to-many (composite key on join table)
            modelBuilder.Entity<ServiceToothScope>(e =>
            {
                e.HasKey(x => new { x.service_id, x.tooth_scope });
                e.Property(x => x.tooth_scope).HasMaxLength(25);
                e.HasOne(x => x.service)
                 .WithMany(s => s.tooth_scopes)
                 .HasForeignKey(x => x.service_id)
                 .OnDelete(DeleteBehavior.Cascade);
            });
            
            // === ONE-TO-MANY RELATIONSHIPS WITH CASCADE DELETE ===
            // CASCADE means deleting the parent automatically deletes all child records
            // Use this when child records don't make sense without their parent
            
            // Appointment belongs to a Patient (CASCADE: deleting Patient deletes all their Appointments)
            modelBuilder.Entity<Appointment>()
                .HasOne(a => a.patient)
                .WithMany(p => p.appointments)
                .HasForeignKey(a => a.patient_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // Appointment belongs to a Staff member (CASCADE: deleting Staff deletes their Appointments)
            modelBuilder.Entity<Appointment>()
                .HasOne(a => a.staff)
                .WithMany(s => s.appointments)
                .HasForeignKey(a => a.staff_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // Appointment has a Status (CASCADE: deleting Status deletes related Appointments)
            modelBuilder.Entity<Appointment>()
                .HasOne(a => a.status)
                .WithMany(s => s.appointments)
                .HasForeignKey(a => a.status_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // === UNIQUE INDEX CONFIGURATIONS ===
            // Ensure certain fields have unique values across the entire table
            
            // AppointmentStatus names must be unique (e.g., can't have two "Scheduled" statuses)
            modelBuilder.Entity<AppointmentStatus>(entity =>
            {
                entity.HasIndex(e => e.name).IsUnique();
            });

            // ToothStatus codes must be unique (e.g., can't have duplicate status codes)
            modelBuilder.Entity<ToothStatus>(entity =>
            {
                entity.HasIndex(e => e.code).IsUnique();
            });
            
            // === MORE CASCADE DELETE RELATIONSHIPS ===
            
            // Prescription belongs to a Treatment (CASCADE: deleting Treatment deletes its Prescriptions)
            modelBuilder.Entity<Prescription>()
                .HasOne(p => p.treatment)
                .WithMany(t => t.prescriptions)
                .HasForeignKey(p => p.treatment_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // BillingLineItem belongs to a Billing (CASCADE: deleting Billing deletes all line items)
            modelBuilder.Entity<BillingLineItem>()
                .HasOne(bli => bli.billing)
                .WithMany(b => b.billing_line_Item)
                .HasForeignKey(bli => bli.billing_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // === SET NULL DELETE BEHAVIOR ===
            // SET NULL means when the parent is deleted, the foreign key in child is set to NULL
            // This keeps the child record but removes the reference to the deleted parent
            
            // BillingLineItem optionally references a Treatment (SET NULL: deleting Treatment keeps BillingLineItem but clears treatment_id)
            modelBuilder.Entity<BillingLineItem>()
                .HasOne(bli => bli.treatment)
                .WithMany(t => t.billing_line_item)
                .HasForeignKey(bli => bli.treatment_id)
                .OnDelete(DeleteBehavior.SetNull);

            // BillingLineItem optionally references a Service (SET NULL)
            modelBuilder.Entity<BillingLineItem>()
                .HasOne(bli => bli.service)
                .WithMany()
                .HasForeignKey(bli => bli.service_id)
                .OnDelete(DeleteBehavior.SetNull);
            
            // Payment belongs to a Billing (CASCADE: deleting Billing deletes all its Payments)
            modelBuilder.Entity<Payment>()
                .HasOne(p => p.billing)
                .WithMany(b => b.payment)
                .HasForeignKey(p => p.billing_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // Tooth belongs to a Patient (CASCADE: deleting Patient deletes all their Teeth records)
            modelBuilder.Entity<Tooth>()
                .HasOne(t => t.patient)
                .WithMany(p => p.teeth)
                .HasForeignKey(t => t.patient_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // Tooth has a ToothStatus (CASCADE: deleting ToothStatus deletes related Teeth)
            modelBuilder.Entity<Tooth>()
                .HasOne(t => t.tooth_status)
                .WithMany(ts => ts.teeth)
                .HasForeignKey(t => t.tooth_status_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // Document belongs to a Patient (CASCADE: deleting Patient deletes their Documents)
            modelBuilder.Entity<Document>()
                .HasOne(d => d.patient)
                .WithMany(p => p.documents)
                .HasForeignKey(d => d.patient_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // Document optionally references a Tooth (SET NULL: deleting Tooth keeps Document but clears tooth_id)
            modelBuilder.Entity<Document>()
                .HasOne(d => d.tooth)
                .WithMany(t => t.documents)
                .HasForeignKey(d => d.tooth_id)
                .OnDelete(DeleteBehavior.SetNull);
            
            // Document optionally references a Treatment (SET NULL: deleting Treatment keeps Document but clears treatment_id)
            modelBuilder.Entity<Document>()
                .HasOne(d => d.treatment)
                .WithMany(t => t.documents)
                .HasForeignKey(d => d.treatment_id)
                .OnDelete(DeleteBehavior.SetNull);
            
            // SaleItem belongs to a Patient (CASCADE: deleting Patient deletes their SaleItems)
            modelBuilder.Entity<SaleItem>()
                .HasOne(si => si.patient)
                .WithMany(p => p.sale_items)
                .HasForeignKey(si => si.patient_id)
                .OnDelete(DeleteBehavior.Cascade);
            
            // SaleItem optionally has a DiscountType (SET NULL: deleting DiscountType keeps SaleItem but clears discount_id)
            modelBuilder.Entity<SaleItem>()
                .HasOne(si => si.discount_type)
                .WithMany(dt => dt.sale_item)
                .HasForeignKey(si => si.discount_id)
                .OnDelete(DeleteBehavior.SetNull);
            
            // === DECIMAL PRECISION CONFIGURATIONS ===
            // Configure how decimal numbers are stored in the database
            // decimal(18,2) means: 18 total digits, with 2 digits after the decimal point
            // This is important for financial data to prevent rounding errors
            
            modelBuilder.Entity<Billing>()
                .Property(b => b.total_amount)
                .HasColumnType("decimal(18,2)"); // Example: 9999999999999999.99
            
            modelBuilder.Entity<Billing>()
                .Property(b => b.amount_paid)
                .HasColumnType("decimal(18,2)");
            
            modelBuilder.Entity<BillingLineItem>()
                .Property(bli => bli.unit_price)
                .HasColumnType("decimal(18,2)");
            
            modelBuilder.Entity<BillingLineItem>()
                .Property(bli => bli.discount_percentage)
                .HasColumnType("decimal(5,2)"); // Example: 100.00 (for percentages)
            
            modelBuilder.Entity<DiscountType>()
                .Property(dt => dt.discount_percentage)
                .HasColumnType("decimal(5,2)");
            
            modelBuilder.Entity<SaleItem>()
                .Property(si => si.cost)
                .HasColumnType("decimal(18,2)");
            
            modelBuilder.Entity<Payment>()
                .Property(p => p.amount)
                .HasColumnType("decimal(18,2)");
            
            modelBuilder.Entity<Service>()
                .Property(s => s.cost)
                .HasColumnType("decimal(18,2)");

            modelBuilder.Entity<SurfacePricingTier>()
                .Property(p => p.multiplier)
                .HasColumnType("decimal(5,2)");
            
            // === DEFAULT VALUES ===
            // These values are automatically set when creating new records if not specified
            
            modelBuilder.Entity<Staff>()
                .Property(s => s.is_active)
                .HasDefaultValue(true); // New staff members are active by default
            
            modelBuilder.Entity<Billing>()
                .Property(b => b.total_amount)
                .HasDefaultValue(0.00m); // New bills start at $0.00
            
            modelBuilder.Entity<Billing>()
                .Property(b => b.amount_paid)
                .HasDefaultValue(0.00m); // No payment made yet by default
            
            modelBuilder.Entity<Billing>()
                .Property(b => b.status)
                .HasDefaultValue("Draft"); // New bills start as Draft
            
            modelBuilder.Entity<BillingLineItem>()
                .Property(bli => bli.quantity)
                .HasDefaultValue(1); // Default quantity is 1 item
            
            modelBuilder.Entity<BillingLineItem>()
                .Property(bli => bli.discount_percentage)
                .HasDefaultValue(0.00m); // No discount by default
            
            modelBuilder.Entity<Document>()
                .Property(d => d.is_sensitive)
                .HasDefaultValue(false); // Documents are not sensitive by default
            
            modelBuilder.Entity<Payment>()
                .Property(p => p.payment_date)
                .HasDefaultValueSql("NOW()"); // Payment date is automatically set to current time
            
            // === AUDIT TIMESTAMPS ===
            // Automatically track when records are created and updated
            
            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                // For all entities that inherit from BaseAuditableEntity
                if (typeof(BaseAuditableEntity).IsAssignableFrom(entityType.ClrType))
                {
                    // Set CreatedAt to current timestamp when record is created
                    modelBuilder.Entity(entityType.ClrType)
                        .Property(nameof(BaseAuditableEntity.created_at))
                        .HasDefaultValueSql("NOW()");
                    
                    // Set UpdatedAt to current timestamp when record is created or modified
                    modelBuilder.Entity(entityType.ClrType)
                        .Property(nameof(BaseAuditableEntity.updated_at))
                        .HasDefaultValueSql("NOW()");
                }
            }
            
            // === NOTIFICATION-RELATED RELATIONSHIPS ===

            // PersonContactMethod unique constraint (person_id, channel, contact_value)
            modelBuilder.Entity<PersonContactMethod>()
                .HasIndex(e => new { e.person_id, e.channel, e.contact_value })
                .IsUnique();

            modelBuilder.Entity<PersonContactMethod>()
                .HasOne(e => e.person)
                .WithMany(p => p.contact_methods)
                .HasForeignKey(e => e.person_id)
                .OnDelete(DeleteBehavior.Cascade);

            // NotificationTopic unique code
            modelBuilder.Entity<NotificationTopic>()
                .HasIndex(e => e.code)
                .IsUnique();

            // PersonNotificationPreference unique constraint (person_id, topic_id, channel)
            modelBuilder.Entity<PersonNotificationPreference>()
                .HasIndex(e => new { e.person_id, e.topic_id, e.channel })
                .IsUnique();

            modelBuilder.Entity<PersonNotificationPreference>()
                .HasOne(e => e.person)
                .WithMany(p => p.notification_preferences)
                .HasForeignKey(e => e.person_id)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<PersonNotificationPreference>()
                .HasOne(e => e.topic)
                .WithMany(t => t.preferences)
                .HasForeignKey(e => e.topic_id)
                .OnDelete(DeleteBehavior.Cascade);

            // NotificationTemplate unique code
            modelBuilder.Entity<NotificationTemplate>()
                .HasIndex(e => e.code)
                .IsUnique();

            modelBuilder.Entity<NotificationTemplate>()
                .HasOne(e => e.topic)
                .WithMany(t => t.templates)
                .HasForeignKey(e => e.topic_id)
                .OnDelete(DeleteBehavior.Restrict);

            // NotificationCampaign relationships
            modelBuilder.Entity<NotificationCampaign>()
                .HasOne(e => e.topic)
                .WithMany(t => t.campaigns)
                .HasForeignKey(e => e.topic_id)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<NotificationCampaign>()
                .HasOne(e => e.template)
                .WithMany()
                .HasForeignKey(e => e.template_id)
                .OnDelete(DeleteBehavior.SetNull);

            // Notification relationships
            modelBuilder.Entity<Notification>()
                .HasOne(e => e.topic)
                .WithMany(t => t.notifications)
                .HasForeignKey(e => e.topic_id)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Notification>()
                .HasOne(e => e.template)
                .WithMany(t => t.notifications)
                .HasForeignKey(e => e.template_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Notification>()
                .HasOne(e => e.campaign)
                .WithMany(c => c.notifications)
                .HasForeignKey(e => e.campaign_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Notification>()
                .HasOne(e => e.appointment)
                .WithMany()
                .HasForeignKey(e => e.appointment_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Notification>()
                .HasOne(e => e.patient)
                .WithMany()
                .HasForeignKey(e => e.patient_id)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Notification>()
                .HasOne(e => e.staff)
                .WithMany()
                .HasForeignKey(e => e.staff_id)
                .OnDelete(DeleteBehavior.SetNull);

            // NotificationRecipient unique constraint (notification_id, person_id, recipient_address)
            modelBuilder.Entity<NotificationRecipient>()
                .HasIndex(e => new { e.notification_id, e.person_id, e.recipient_address })
                .IsUnique();

            modelBuilder.Entity<NotificationRecipient>()
                .HasOne(e => e.notification)
                .WithMany(n => n.recipients)
                .HasForeignKey(e => e.notification_id)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<NotificationRecipient>()
                .HasOne(e => e.person)
                .WithMany()
                .HasForeignKey(e => e.person_id)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<NotificationRecipient>()
                .HasOne(e => e.contact_method)
                .WithMany()
                .HasForeignKey(e => e.contact_method_id)
                .OnDelete(DeleteBehavior.SetNull);

            // NotificationProviderEvent relationships
            modelBuilder.Entity<NotificationProviderEvent>()
                .HasOne(e => e.notification_recipient)
                .WithMany(r => r.provider_events)
                .HasForeignKey(e => e.notification_recipient_id)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<NotificationProviderEvent>()
                .Property(e => e.payload)
                .HasColumnType("jsonb");

            modelBuilder.Entity<NotificationCampaign>()
                .Property(e => e.filter_criteria_json)
                .HasColumnType("jsonb");

            modelBuilder.Entity<NotificationCampaign>()
                .Property(e => e.payload_json)
                .HasColumnType("jsonb");

            // PersonChannelSuppression unique constraint (person_id, channel, contact_value)
            modelBuilder.Entity<PersonChannelSuppression>()
                .HasIndex(e => new { e.person_id, e.channel, e.contact_value })
                .IsUnique();

            modelBuilder.Entity<PersonChannelSuppression>()
                .HasOne(e => e.person)
                .WithMany(p => p.channel_suppressions)
                .HasForeignKey(e => e.person_id)
                .OnDelete(DeleteBehavior.Cascade);

            // Notification default values
            modelBuilder.Entity<PersonContactMethod>()
                .Property(e => e.is_primary).HasDefaultValue(false);
            modelBuilder.Entity<PersonContactMethod>()
                .Property(e => e.is_verified).HasDefaultValue(false);
            modelBuilder.Entity<PersonContactMethod>()
                .Property(e => e.is_active).HasDefaultValue(true);

            modelBuilder.Entity<NotificationTopic>()
                .Property(e => e.is_active).HasDefaultValue(true);
            modelBuilder.Entity<NotificationTopic>()
                .Property(e => e.audience_scope).HasDefaultValue("Any");

            modelBuilder.Entity<PersonNotificationPreference>()
                .Property(e => e.is_enabled).HasDefaultValue(true);
            modelBuilder.Entity<PersonNotificationPreference>()
                .Property(e => e.opt_in_status).HasDefaultValue("Implicit");

            modelBuilder.Entity<NotificationTemplate>()
                .Property(e => e.is_active).HasDefaultValue(true);
            modelBuilder.Entity<NotificationTemplate>()
                .Property(e => e.audience_scope).HasDefaultValue("Any");
            modelBuilder.Entity<NotificationTemplate>()
                .Property(e => e.provider).HasDefaultValue("AmazonSES");

            modelBuilder.Entity<NotificationCampaign>()
                .Property(e => e.audience_scope).HasDefaultValue("Any");
            modelBuilder.Entity<NotificationCampaign>()
                .Property(e => e.status).HasDefaultValue("Draft");

            modelBuilder.Entity<Notification>()
                .Property(e => e.provider).HasDefaultValue("AmazonSES");
            modelBuilder.Entity<Notification>()
                .Property(e => e.status).HasDefaultValue("Queued");

            modelBuilder.Entity<NotificationRecipient>()
                .Property(e => e.recipient_type).HasDefaultValue("Primary");
            modelBuilder.Entity<NotificationRecipient>()
                .Property(e => e.delivery_status).HasDefaultValue("Queued");

            modelBuilder.Entity<NotificationProviderEvent>()
                .Property(e => e.provider).HasDefaultValue("AmazonSES");

            modelBuilder.Entity<PersonChannelSuppression>()
                .Property(e => e.is_active).HasDefaultValue(true);

            // === DATA SEEDING ===
            modelBuilder.Entity<AppointmentStatus>().HasData(
                new AppointmentStatus { id = new Guid("cf063462-6a13-43d1-ac87-c18d161aa954"), name = "Scheduled" },
                new AppointmentStatus { id = new Guid("68727843-03b7-4cec-bbe4-ba837a1f398d"), name = "Confirmed" },
                new AppointmentStatus { id = new Guid("b43df020-3abd-442c-8b04-c70a2bc42062"), name = "Cancelled" },
                new AppointmentStatus { id = new Guid("0b01d9d2-5645-48d7-8ed8-edb1e9b8af5b"), name = "Completed" }
            );

            modelBuilder.Entity<DocumentType>().HasData(
                new DocumentType { id = new Guid("de3b98d3-9281-439c-a014-0d87e38cdb5a"), document_type_code = "XRAY", name = "X-Ray" },
                new DocumentType { id = new Guid("4ba01043-3d4d-440f-85ca-79f7c6fd52f2"), document_type_code = "CONSENT", name = "Consent Form" },
                new DocumentType { id = new Guid("e8a3bf49-f083-443e-9749-00f54f7bc4bb"), document_type_code = "OTHER", name = "Other" }
            );

            modelBuilder.Entity<DiscountType>().HasData(
                new DiscountType { id = new Guid("d0115ad2-4098-42f9-b1c2-1faddf373ccb"), discount_name = "Senior Citizen", discount_percentage = 10 },
                new DiscountType { id = new Guid("782b35f4-1252-4de6-a710-9b2681112f7f"), discount_name = "Student", discount_percentage = 5 }
            );

            modelBuilder.Entity<Role>().HasData(
                new Role { id = new Guid("4c64b60f-eb58-4c28-b4ee-8d5bf850b3b6"), name = "Admin" },
                new Role { id = new Guid("c96127a9-12dd-4211-85ed-8079504231ca"), name = "Dentist" },
                new Role { id = new Guid("1160be54-0d90-425d-aae1-e30491121809"), name = "Receptionist" }
            );

            modelBuilder.Entity<Specialty>().HasData(
                new Specialty { id = new Guid("a5f1f0fe-7e51-4b0f-8ccf-3b9e0e24f001"), name = "General Dentistry", description = "General practice" }
            );

            modelBuilder.Entity<ToothStatus>().HasData(
                new ToothStatus { id = new Guid("23ab8f4c-1944-46df-80d9-dc137752f649"), code = "HEALTHY", description = "Healthy" },
                new ToothStatus { id = new Guid("665eb447-6d2e-4889-97b0-ea80c931c7bd"), code = "CAVITY", description = "Cavity" },
                new ToothStatus { id = new Guid("58921fa0-25c3-45f4-976c-ea17379a98ed"), code = "MISSING", description = "Missing" },
                new ToothStatus { id = new Guid("49bc7706-a3d4-4927-a4d8-9c505dbd426a"), code = "OTHER", description = "Other" }
            );
        }

        public void SeedData()
        {
            // Idempotent, one-row-per-table seed. Respects FKs and required fields.
            var isRelational = Database.IsRelational();
            using var tx = isRelational ? Database.BeginTransaction() : null;
            var now = DateTime.UtcNow;

            // 1) Lookup/reference tables (create only if empty)
            if (!Role.Any())
            {
                Role.Add(new Role { id = Guid.NewGuid(), name = "Admin" });
                SaveChanges();
            }

            if (!Specialty.Any())
            {
                Specialty.Add(new Specialty { id = Guid.NewGuid(), name = "General Dentistry", description = "General practice" });
                SaveChanges();
            }

            if (!AppointmentStatus.Any())
            {
                AppointmentStatus.Add(new AppointmentStatus { id = Guid.NewGuid(), name = "Scheduled" });
                SaveChanges();
            }

            if (!ToothStatus.Any())
            {
                ToothStatus.Add(new ToothStatus { id = Guid.NewGuid(), code = "HEALTHY", description = "Healthy" });
                SaveChanges();
            }

            if (!DocumentType.Any())
            {
                DocumentType.Add(new DocumentType { id = Guid.NewGuid(), document_type_code = "OTHER", name = "Other" });
                SaveChanges();
            }

            if (!DiscountType.Any())
            {
                DiscountType.Add(new DiscountType { id = Guid.NewGuid(), discount_name = "None", discount_percentage = 0m, created_at = now, updated_at = now });
                SaveChanges();
            }

            if (!Service.Any())
            {
                var specialty = Specialty.First();
                Service.Add(new Service { id = Guid.NewGuid(), name = "Cleaning", description = "Basic cleaning", cost = 80m, specialty_id = specialty.id });
                SaveChanges();
            }

            // 2) Core person record (use the same person for Staff and Patient to keep one row in Person)
            Person person;
            if (!Person.Any())
            {
                person = new Person
                {
                    id = Guid.NewGuid(),
                    first_name = "Alex",
                    last_name = "Smith",
                    date_of_birth = now.AddYears(-30),
                    gender = "Other",
                    email = "alex.smith@example.com",
                    phone_number = "+10000000000",
                    address = "123 Seed St",
                    a_identifier = "PER-001",
                    created_at = now,
                    updated_at = now
                };
                Person.Add(person);
                SaveChanges();
            }
            else
            {
                person = Person.First();
            }

            // 3) Staff and Patient
            Staff staff;
            if (!Staff.Any())
            {
                var role = Role.First();
                var specialty = Specialty.FirstOrDefault();
                staff = new Staff
                {
                    id = Guid.NewGuid(),
                    person_id = person.id,
                    role_id = role.id,
                    specialty_id = specialty?.id,
                    license_number = "LIC-1001",
                    is_active = true,
                    created_at = now,
                    updated_at = now,
                    created_by = "seed",
                    updated_by = "seed"
                };
                Staff.Add(staff);
                SaveChanges();
            }
            else
            {
                staff = Staff.First();
            }

            Patient patient;
            if (!Patient.Any())
            {
                patient = new Patient
                {
                    id = Guid.NewGuid(),
                    person_id = person.id,
                    emergency_contact_name = "Jamie Seed",
                    emergency_contact_phone = "+10000000001",
                    created_at = now,
                    updated_at = now,
                    created_by = "seed",
                    updated_by = "seed",
                    Person = person
                };
                Patient.Add(patient);
                SaveChanges();
            }
            else
            {
                patient = Patient.First();
            }

            // 4) Tooth for the patient
            Tooth tooth;
            if (!Tooth.Any())
            {
                var toothStatus = ToothStatus.First();
                tooth = new Tooth
                {
                    id = Guid.NewGuid(),
                    patient_id = patient.id,
                    patient = patient,
                    tooth_number = 1,
                    tooth_name = "Tooth 1",
                    tooth_status_id = toothStatus.id,
                    tooth_status = toothStatus,
                    created_at = now,
                    updated_at = now
                };
                Tooth.Add(tooth);
                SaveChanges();
            }
            else
            {
                tooth = Tooth.First();
            }

            // 5) Appointment
            Appointment appointment;
            if (!Appointment.Any())
            {
                var status = AppointmentStatus.First();
                appointment = new Appointment
                {
                    id = Guid.NewGuid(),
                    patient_id = patient.id,
                    patient = patient,
                    staff_id = staff.id,
                    staff = staff,
                    status_id = status.id,
                    status = status,
                    appointment_start_time = now.AddDays(1),
                    duration_minutes = 30,
                    reason_for_visit = "Routine checkup",
                    notes = "Seeded appointment",
                    created_at = now,
                    updated_at = now
                };
                Appointment.Add(appointment);
                SaveChanges();
            }
            else
            {
                appointment = Appointment.First();
            }

            // 6) Treatment
            Treatment treatment;
            if (!Treatment.Any())
            {
                var service = Service.First();
                treatment = new Treatment
                {
                    id = Guid.NewGuid(),
                    appointment_id = appointment.id,
                    appointment = appointment,
                    patient_id = patient.id,
                    patient = patient,
                    staff_id = staff.id,
                    staff = staff,
                    service_id = service.id,
                    service = service,
                    treatment_scope = "SingleTooth",
                    notes = "Initial treatment",
                    created_at = now,
                    updated_at = now
                };
                // Link tooth via many-to-many
                treatment.teeth.Add(tooth);
                Treatment.Add(treatment);
                SaveChanges();
            }
            else
            {
                treatment = Treatment.First();
            }

            // 7) Billing
            Billing billing;
            if (!Billing.Any())
            {
                billing = new Billing
                {
                    id = Guid.NewGuid(),
                    patient_id = patient.id,
                    issue_date = now.Date,
                    due_date = now.Date.AddDays(30),
                    total_amount = 100m,
                    amount_paid = 20m,
                    status = "Partial",
                    created_at = now,
                    updated_at = now,
                    created_by = "seed",
                    updated_by = "seed",
                    patient = patient,
                    billing_line_Item = new List<BillingLineItem>(),
                    payment = new List<Payment>()
                };
                Billing.Add(billing);
                SaveChanges();
            }
            else
            {
                billing = Billing.First();
            }

            // 8) BillingLineItem
            if (!BillingLineItem.Any())
            {
                var firstService = Service.First();
                BillingLineItem.Add(new BillingLineItem
                {
                    id = Guid.NewGuid(),
                    billing_id = billing.id,
                    billing = billing,
                    treatment_id = treatment.id,
                    treatment = treatment,
                    service_id = firstService.id,
                    service = firstService,
                    line_item_type = "Service",
                    description = "Treatment charge",
                    quantity = 1,
                    unit_price = 100m,
                    discount_percentage = 0m,
                    created_at = now,
                    created_by = "seed"
                });
                SaveChanges();
            }

            // 9) Payment
            if (!Payment.Any())
            {
                Payment.Add(new Payment
                {
                    id = Guid.NewGuid(),
                    billing_id = billing.id,
                    billing = billing,
                    amount = 20m,
                    payment_date = now,
                    method = "Credit Card",
                    transaction_ref = "SEED-REF-1",
                    created_at = now,
                    created_by = "seed"
                });
                SaveChanges();
            }

            // 10) Document
            if (!Document.Any())
            {
                var docType = DocumentType.First();
                Document.Add(new Document
                {
                    id = Guid.NewGuid(),
                    patient_id = patient.id,
                    document_type_id = docType.id,
                    description = "Seed document",
                    document_path = "/var/seed/seed-doc.txt",
                    upload_date = now,
                    is_sensitive = false,
                    created_at = now,
                    updated_at = now,
                    tooth_id = tooth.id,
                    treatment_id = treatment.id
                });
                SaveChanges();
            }

            // 11) Sale Item
            if (!SaleItem.Any())
            {
                var discount = DiscountType.FirstOrDefault();
                SaleItem.Add(new SaleItem
                {
                    id = Guid.NewGuid(),
                    quantity = 1,
                    discount_id = discount?.id,
                    patient_id = patient.id,
                    cost = 50m,
                    created_at = now,
                    updated_at = now,
                    created_by = "seed",
                    updated_by = "seed"
                });
                SaveChanges();
            }

            // 12) Prescription
            if (!Prescription.Any())
            {
                Prescription.Add(new Prescription
                {
                    id = Guid.NewGuid(),
                    treatment_id = treatment.id,
                    treatment = treatment,
                    drug_name = "Ibuprofen",
                    dosage = "200mg",
                    instructions = "Take twice daily after meals",
                    created_at = now,
                    updated_at = now,
                    created_by = "seed",
                    updated_by = "seed"
                });
                SaveChanges();
            }

            // 13) Notification Topics — the topic catalog
            if (!NotificationTopic.Any())
            {
                var topics = new[]
                {
                    new NotificationTopic { id = Guid.NewGuid(), code = "APPOINTMENT_CONFIRMATION", name = "Appointment Confirmation", category = "Transactional", audience_scope = "Patient", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "APPOINTMENT_UPDATED", name = "Appointment Updated", category = "Transactional", audience_scope = "Patient", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "APPOINTMENT_CANCELLED", name = "Appointment Cancelled", category = "Transactional", audience_scope = "Patient", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "APPOINTMENT_REMINDER", name = "Appointment Reminder", category = "Transactional", audience_scope = "Patient", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "MARKETING_PROMOTION", name = "Marketing Promotion", category = "Marketing", audience_scope = "Patient", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "MARKETING_COUPON", name = "Marketing Coupon", category = "Marketing", audience_scope = "Patient", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "BIRTHDAY_GREETING", name = "Birthday Greeting", category = "Greeting", audience_scope = "Any", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "RECALL_CAMPAIGN", name = "Recall Campaign", category = "Marketing", audience_scope = "Patient", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "STAFF_ALERT", name = "Staff Alert", category = "Operational", audience_scope = "Staff", created_at = now, updated_at = now, created_by = "seed" },
                    new NotificationTopic { id = Guid.NewGuid(), code = "SYSTEM_NOTICE", name = "System Notice", category = "Operational", audience_scope = "Any", created_at = now, updated_at = now, created_by = "seed" },
                };
                NotificationTopic.AddRange(topics);
                SaveChanges();
            }

            // 14) Notification Templates — seeded per topic for Email channel
            if (!NotificationTemplate.Any())
            {
                var topicMap = NotificationTopic.ToDictionary(t => t.code, t => t.id);

                var templates = new List<NotificationTemplate>();

                if (topicMap.TryGetValue("APPOINTMENT_CONFIRMATION", out var confirmId))
                {
                    templates.Add(new NotificationTemplate
                    {
                        id = Guid.NewGuid(),
                        code = "APPOINTMENT_CONFIRMATION_EMAIL",
                        topic_id = confirmId,
                        channel = "Email",
                        audience_scope = "Patient",
                        provider = "AmazonSES",
                        subject_template = "Your Appointment is Confirmed - BellaDent Dental Clinic",
                        body_html = @"<div style=""font-family:Arial,sans-serif;max-width:600px;margin:0 auto"">
<h2 style=""color:#2c5282"">Appointment Confirmed</h2>
<p>Dear Patient,</p>
<p>Your dental appointment has been confirmed with the following details:</p>
<table style=""border-collapse:collapse;width:100%;margin:16px 0"">
<tr><td style=""padding:8px;font-weight:bold"">Date:</td><td style=""padding:8px"">{{appointment_date}}</td></tr>
<tr><td style=""padding:8px;font-weight:bold"">Time:</td><td style=""padding:8px"">{{appointment_time}}</td></tr>
</table>
<p>Please arrive 10 minutes early. If you need to reschedule, contact us at your earliest convenience.</p>
<p style=""margin-top:24px"">Best regards,<br/><strong>BellaDent Dental Clinic</strong></p>
</div>",
                        body_text = "Appointment Confirmed\n\nYour dental appointment has been confirmed.\nDate: {{appointment_date}}\nTime: {{appointment_time}}\n\nPlease arrive 10 minutes early.\n\nBellaDent Dental Clinic",
                        is_active = true,
                        created_at = now,
                        updated_at = now,
                        created_by = "seed"
                    });
                }

                if (topicMap.TryGetValue("APPOINTMENT_UPDATED", out var updatedId))
                {
                    templates.Add(new NotificationTemplate
                    {
                        id = Guid.NewGuid(),
                        code = "APPOINTMENT_UPDATED_EMAIL",
                        topic_id = updatedId,
                        channel = "Email",
                        audience_scope = "Patient",
                        provider = "AmazonSES",
                        subject_template = "Your Appointment Has Been Updated - BellaDent Dental Clinic",
                        body_html = @"<div style=""font-family:Arial,sans-serif;max-width:600px;margin:0 auto"">
<h2 style=""color:#2c5282"">Appointment Updated</h2>
<p>Dear Patient,</p>
<p>Your appointment has been updated. Here are the new details:</p>
<table style=""border-collapse:collapse;width:100%;margin:16px 0"">
<tr><td style=""padding:8px;font-weight:bold"">Date:</td><td style=""padding:8px"">{{appointment_date}}</td></tr>
<tr><td style=""padding:8px;font-weight:bold"">Time:</td><td style=""padding:8px"">{{appointment_time}}</td></tr>
</table>
<p>If you have any questions, please don't hesitate to contact us.</p>
<p style=""margin-top:24px"">Best regards,<br/><strong>BellaDent Dental Clinic</strong></p>
</div>",
                        body_text = "Appointment Updated\n\nYour appointment has been updated.\nDate: {{appointment_date}}\nTime: {{appointment_time}}\n\nBellaDent Dental Clinic",
                        is_active = true,
                        created_at = now,
                        updated_at = now,
                        created_by = "seed"
                    });
                }

                if (topicMap.TryGetValue("APPOINTMENT_CANCELLED", out var cancelledId))
                {
                    templates.Add(new NotificationTemplate
                    {
                        id = Guid.NewGuid(),
                        code = "APPOINTMENT_CANCELLED_EMAIL",
                        topic_id = cancelledId,
                        channel = "Email",
                        audience_scope = "Patient",
                        provider = "AmazonSES",
                        subject_template = "Your Appointment Has Been Cancelled - BellaDent Dental Clinic",
                        body_html = @"<div style=""font-family:Arial,sans-serif;max-width:600px;margin:0 auto"">
<h2 style=""color:#c53030"">Appointment Cancelled</h2>
<p>Dear Patient,</p>
<p>Your appointment has been cancelled. If you did not request this cancellation or wish to reschedule, please contact us.</p>
<p style=""margin-top:24px"">Best regards,<br/><strong>BellaDent Dental Clinic</strong></p>
</div>",
                        body_text = "Appointment Cancelled\n\nYour appointment has been cancelled. If you did not request this or wish to reschedule, please contact us.\n\nBellaDent Dental Clinic",
                        is_active = true,
                        created_at = now,
                        updated_at = now,
                        created_by = "seed"
                    });
                }

                if (topicMap.TryGetValue("APPOINTMENT_REMINDER", out var reminderId))
                {
                    templates.Add(new NotificationTemplate
                    {
                        id = Guid.NewGuid(),
                        code = "APPOINTMENT_REMINDER_EMAIL",
                        topic_id = reminderId,
                        channel = "Email",
                        audience_scope = "Patient",
                        provider = "AmazonSES",
                        subject_template = "Reminder: Your Appointment is Coming Up - BellaDent Dental Clinic",
                        body_html = @"<div style=""font-family:Arial,sans-serif;max-width:600px;margin:0 auto"">
<h2 style=""color:#2c5282"">Appointment Reminder</h2>
<p>Dear Patient,</p>
<p>This is a reminder about your upcoming appointment:</p>
<table style=""border-collapse:collapse;width:100%;margin:16px 0"">
<tr><td style=""padding:8px;font-weight:bold"">Date:</td><td style=""padding:8px"">{{appointment_date}}</td></tr>
<tr><td style=""padding:8px;font-weight:bold"">Time:</td><td style=""padding:8px"">{{appointment_time}}</td></tr>
</table>
<p>Please arrive 10 minutes early. If you need to reschedule, contact us as soon as possible.</p>
<p style=""margin-top:24px"">Best regards,<br/><strong>BellaDent Dental Clinic</strong></p>
</div>",
                        body_text = "Appointment Reminder\n\nYour upcoming appointment:\nDate: {{appointment_date}}\nTime: {{appointment_time}}\n\nPlease arrive 10 minutes early.\n\nBellaDent Dental Clinic",
                        is_active = true,
                        created_at = now,
                        updated_at = now,
                        created_by = "seed"
                    });
                }

                if (templates.Count > 0)
                {
                    NotificationTemplate.AddRange(templates);
                    SaveChanges();
                }
            }

            EnsureNotificationCatalog(now);

            if (isRelational)
            {
                tx!.Commit();
            }
        }

        private void EnsureNotificationCatalog(DateTime now)
        {
            var appointmentReminder = EnsureTopic(["APPOINTMENT_REMINDER", "APPT_REMINDER"], "APPOINTMENT_REMINDER", "Appointment Reminder", "Sent before an upcoming appointment", "Transactional", "Patient", now);
            var billingInvoice = EnsureTopic(["BILLING_INVOICE"], "BILLING_INVOICE", "Billing Invoice", "Invoice or payment reminder sent to patient", "Transactional", "Patient", now);
            var marketingPromotion = EnsureTopic(["MARKETING_PROMOTION", "PROMO_SEASONAL"], "MARKETING_PROMOTION", "Seasonal Promotion", "Marketing offers and seasonal deals", "Marketing", "Patient", now);
            var staffSchedule = EnsureTopic(["STAFF_SCHEDULE", "STAFF_ALERT"], "STAFF_SCHEDULE", "Staff Schedule Update", "Schedule changes communicated to staff", "Operational", "Staff", now);
            var welcomePatient = EnsureTopic(["WELCOME_NEW_PATIENT"], "WELCOME_NEW_PATIENT", "Welcome New Patient", "Welcome message for newly registered patients", "Greeting", "Patient", now);

            EnsureEmailTemplate(appointmentReminder.id, "APPOINTMENT_REMINDER_EMAIL", "Patient",
                "Reminder: Your Appointment is Coming Up - BellaDent Dental Clinic",
                @"<div style=""font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a"">
<h2 style=""color:#0f766e"">Appointment Reminder</h2>
<p>Dear {{patient_name}},</p>
<p>This is a reminder for your upcoming appointment.</p>
<table style=""border-collapse:collapse;width:100%;margin:16px 0"">
<tr><td style=""padding:8px;font-weight:bold"">Date:</td><td style=""padding:8px"">{{appointment_date}}</td></tr>
<tr><td style=""padding:8px;font-weight:bold"">Time:</td><td style=""padding:8px"">{{appointment_time}}</td></tr>
<tr><td style=""padding:8px;font-weight:bold"">Doctor:</td><td style=""padding:8px"">{{staff_name}}</td></tr>
</table>
<p>Please arrive 10 minutes early. If you need to reschedule, contact us as soon as possible.</p>
<p style=""margin-top:24px"">BellaDent Dental Clinic</p>
</div>",
                "Dear {{patient_name}}, this is a reminder for your appointment on {{appointment_date}} at {{appointment_time}} with {{staff_name}}. Please arrive 10 minutes early.",
                now);

            EnsureEmailTemplate(billingInvoice.id, "BILLING_INVOICE_EMAIL", "Patient",
                "Your BellaDent Invoice - Rs {{total_amount}}",
                @"<div style=""font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a"">
<h2 style=""color:#0f766e"">Invoice Reminder</h2>
<p>Dear {{patient_name}},</p>
<p>Your invoice summary is below.</p>
<table style=""border-collapse:collapse;width:100%;margin:16px 0"">
<tr><td style=""padding:8px;font-weight:bold"">Total:</td><td style=""padding:8px"">Rs {{total_amount}}</td></tr>
<tr><td style=""padding:8px;font-weight:bold"">Balance:</td><td style=""padding:8px"">Rs {{balance_due}}</td></tr>
<tr><td style=""padding:8px;font-weight:bold"">Due date:</td><td style=""padding:8px"">{{due_date}}</td></tr>
</table>
<p>Please contact us for payment options.</p>
<p style=""margin-top:24px"">BellaDent Dental Clinic</p>
</div>",
                "Dear {{patient_name}}, your BellaDent invoice total is Rs {{total_amount}} with Rs {{balance_due}} due by {{due_date}}.",
                now);

            EnsureEmailTemplate(marketingPromotion.id, "MARKETING_PROMOTION_EMAIL", "Patient",
                "Special Offer from BellaDent",
                @"<div style=""font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a"">
<h2 style=""color:#0f766e"">A BellaDent Offer For You</h2>
<p>Hi {{patient_name}},</p>
<p>{{promo_details}}</p>
<p>Book your appointment when convenient and our team will help you choose the right care plan.</p>
<p style=""margin-top:24px"">BellaDent Dental Clinic</p>
</div>",
                "Hi {{patient_name}}, {{promo_details}} Book your appointment when convenient.",
                now);

            EnsureEmailTemplate(staffSchedule.id, "STAFF_SCHEDULE_EMAIL", "Staff",
                "Schedule Update - {{schedule_date}}",
                @"<div style=""font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a"">
<h2 style=""color:#0f766e"">Schedule Update</h2>
<p>Hi {{staff_name}},</p>
<p>Your schedule for <strong>{{schedule_date}}</strong> has been updated. Please check the portal for details.</p>
<p style=""margin-top:24px"">BellaDent Admin</p>
</div>",
                "Hi {{staff_name}}, your schedule for {{schedule_date}} has been updated. Please check the portal.",
                now);

            EnsureEmailTemplate(welcomePatient.id, "WELCOME_NEW_PATIENT_EMAIL", "Patient",
                "Welcome to BellaDent Dental Clinic",
                @"<div style=""font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a"">
<h2 style=""color:#0f766e"">Welcome to BellaDent</h2>
<p>Dear {{patient_name}},</p>
<p>Welcome to BellaDent Dental Clinic. We look forward to providing excellent dental care for you.</p>
<p style=""margin-top:24px"">BellaDent Dental Clinic</p>
</div>",
                "Dear {{patient_name}}, welcome to BellaDent Dental Clinic. We look forward to caring for you.",
                now);

            SaveChanges();
        }

        private NotificationTopic EnsureTopic(
            string[] aliases,
            string code,
            string name,
            string description,
            string category,
            string audienceScope,
            DateTime now)
        {
            var topic = NotificationTopic.FirstOrDefault(t => aliases.Contains(t.code));
            if (topic != null)
            {
                return topic;
            }

            topic = new NotificationTopic
            {
                id = Guid.NewGuid(),
                code = code,
                name = name,
                description = description,
                category = category,
                audience_scope = audienceScope,
                is_active = true,
                created_at = now,
                updated_at = now,
                created_by = "seed"
            };
            NotificationTopic.Add(topic);
            SaveChanges();
            return topic;
        }

        private void EnsureEmailTemplate(
            Guid topicId,
            string code,
            string audienceScope,
            string subject,
            string bodyHtml,
            string bodyText,
            DateTime now)
        {
            if (NotificationTemplate.Any(t => t.topic_id == topicId && t.channel == "Email" && t.is_active))
            {
                return;
            }

            NotificationTemplate.Add(new NotificationTemplate
            {
                id = Guid.NewGuid(),
                code = code,
                topic_id = topicId,
                channel = "Email",
                audience_scope = audienceScope,
                provider = "GenericSMTP",
                subject_template = subject,
                body_html = bodyHtml,
                body_text = bodyText,
                is_active = true,
                created_at = now,
                updated_at = now,
                created_by = "seed"
            });
        }
    }
}
