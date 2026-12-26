using ClinicApi.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace ClinicApi.Migrations
{
    [DbContext(typeof(DentalClinicContext))]
    [Migration("20261226120000_EnableKathmanduTimeZone")]
    public class EnableKathmanduTimeZone : Migration
    {
        internal const string UpgradeSql = """
            DO $$
            BEGIN
                IF to_regclass('clinic_setting') IS NULL THEN
                    RETURN;
                END IF;

                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_constraint
                    WHERE conrelid = 'clinic_setting'::regclass
                      AND conname = 'chk_clinic_setting_time_zone'
                      AND pg_get_constraintdef(oid) LIKE '%Asia/Kathmandu%'
                ) THEN
                    ALTER TABLE clinic_setting
                        DROP CONSTRAINT IF EXISTS chk_clinic_setting_time_zone,
                        ALTER COLUMN time_zone_id SET DEFAULT 'Asia/Kathmandu',
                        ADD CONSTRAINT chk_clinic_setting_time_zone
                            CHECK (time_zone_id IN ('Asia/Kathmandu', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'));
                END IF;

                UPDATE clinic_setting
                SET time_zone_id = 'Asia/Kathmandu'
                WHERE setting_key = 'default'
                    AND time_zone_id = 'America/Chicago'
                    AND created_by = 'system'
                    AND updated_by = 'system';
            END $$;
            """;

        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(UpgradeSql);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Keep existing timezone preferences valid when using an earlier application version.
        }
    }
}
