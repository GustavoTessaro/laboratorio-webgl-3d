using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Laboratorio.Collaboration.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddEntityCreationReceipts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            var sqlServer = ActiveProvider == "Microsoft.EntityFrameworkCore.SqlServer";
            migrationBuilder.CreateTable(
                name: "EntityCreationReceipts",
                columns: table => new
                {
                    RoomId = table.Column<string>(type: sqlServer ? "nvarchar(128)" : "TEXT", maxLength: 128, nullable: false),
                    OperationId = table.Column<Guid>(type: sqlServer ? "uniqueidentifier" : "TEXT", nullable: false),
                    EntityId = table.Column<string>(type: sqlServer ? "nvarchar(36)" : "TEXT", maxLength: 36, nullable: false),
                    PayloadHash = table.Column<string>(type: sqlServer ? "nvarchar(64)" : "TEXT", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EntityCreationReceipts", x => new { x.RoomId, x.OperationId });
                });

            migrationBuilder.CreateIndex(
                name: "IX_EntityCreationReceipts_RoomId_EntityId",
                table: "EntityCreationReceipts",
                columns: new[] { "RoomId", "EntityId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EntityCreationReceipts");
        }
    }
}
