using ClinicApi.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClinicApi.Migrations
{
    /// <inheritdoc />
    [DbContext(typeof(DentalClinicContext))]
    [Migration("20260818120000_AddClinicSettings")]
    public partial class AddClinicSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                CREATE TABLE IF NOT EXISTS clinic_setting (
                    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                    setting_key VARCHAR(80) NOT NULL UNIQUE DEFAULT 'default',
                    date_calendar VARCHAR(40) NOT NULL DEFAULT 'bikram-sambat',
                    time_zone_id VARCHAR(80) NOT NULL DEFAULT 'America/Chicago',
                    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    created_by TEXT,
                    updated_by TEXT,
                    CONSTRAINT chk_clinic_setting_calendar
                        CHECK (date_calendar IN ('bikram-sambat')),
                    CONSTRAINT chk_clinic_setting_time_zone
                        CHECK (time_zone_id IN ('America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'))
                );

                INSERT INTO clinic_setting (setting_key, date_calendar, time_zone_id, created_by, updated_by)
                VALUES ('default', 'bikram-sambat', 'America/Chicago', 'system', 'system')
                ON CONFLICT (setting_key) DO NOTHING;

                CREATE OR REPLACE FUNCTION trigger_set_timestamp()
                RETURNS TRIGGER AS $$
                BEGIN
                  NEW.updated_at = NOW();
                  RETURN NEW;
                END;
                $$ LANGUAGE plpgsql;

                DROP TRIGGER IF EXISTS set_timestamp_clinic_setting ON clinic_setting;
                CREATE TRIGGER set_timestamp_clinic_setting
                BEFORE UPDATE ON clinic_setting
                FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TRIGGER IF EXISTS set_timestamp_clinic_setting ON clinic_setting;
                DROP TABLE IF EXISTS clinic_setting;
                """);
        }
    }
}
