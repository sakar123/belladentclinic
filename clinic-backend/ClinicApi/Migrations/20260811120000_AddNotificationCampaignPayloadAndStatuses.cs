using ClinicApi.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClinicApi.Migrations
{
    /// <inheritdoc />
    [DbContext(typeof(DentalClinicContext))]
    [Migration("20260811120000_AddNotificationCampaignPayloadAndStatuses")]
    public partial class AddNotificationCampaignPayloadAndStatuses : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                ALTER TABLE notification_campaign
                    ADD COLUMN IF NOT EXISTS filter_criteria_json jsonb;

                ALTER TABLE notification_campaign
                    ADD COLUMN IF NOT EXISTS payload_json jsonb;

                ALTER TABLE notification_campaign
                    DROP CONSTRAINT IF EXISTS chk_notification_campaign_status;

                ALTER TABLE notification_campaign
                    ADD CONSTRAINT chk_notification_campaign_status
                    CHECK (status IN ('Draft', 'Scheduled', 'Running', 'Completed', 'Cancelled', 'Failed', 'Partial'));
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                ALTER TABLE notification_campaign
                    DROP CONSTRAINT IF EXISTS chk_notification_campaign_status;

                ALTER TABLE notification_campaign
                    ADD CONSTRAINT chk_notification_campaign_status
                    CHECK (status IN ('Draft', 'Scheduled', 'Running', 'Completed', 'Cancelled'));

                ALTER TABLE notification_campaign
                    DROP COLUMN IF EXISTS payload_json;
                """);
        }
    }
}
