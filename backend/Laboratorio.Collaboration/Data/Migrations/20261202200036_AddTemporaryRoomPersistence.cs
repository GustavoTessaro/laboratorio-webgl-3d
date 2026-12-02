using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Laboratorio.Collaboration.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddTemporaryRoomPersistence : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<byte[]>(
                name: "AccessCodeDigest",
                table: "Rooms",
                type: "binary(32)",
                fixedLength: true,
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CreatedAtUtc",
                table: "Rooms",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "EmptySinceUtc",
                table: "Rooms",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ExpiresAtUtc",
                table: "Rooms",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Kind",
                table: "Rooms",
                type: "nvarchar(9)",
                maxLength: 9,
                nullable: false,
                defaultValue: "Public");

            migrationBuilder.AddColumn<byte[]>(
                name: "ManagementCredentialDigest",
                table: "Rooms",
                type: "binary(32)",
                fixedLength: true,
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "Rooms",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "Laboratório principal");

            migrationBuilder.CreateTable(
                name: "RoomEnvironmentReceipts",
                columns: table => new
                {
                    RoomId = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                    OperationId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    EnvironmentId = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Mode = table.Column<string>(type: "nvarchar(7)", maxLength: 7, nullable: false),
                    CatalogVersion = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RoomEnvironmentReceipts", x => new { x.RoomId, x.OperationId });
                    table.ForeignKey("FK_RoomEnvironmentReceipts_Rooms_RoomId", x => x.RoomId,
                        "Rooms", "RoomId", onDelete: ReferentialAction.Cascade);
                });

            const string copyReceipts = """
                INSERT INTO RoomEnvironmentReceipts (RoomId, OperationId, EnvironmentId, Mode, CatalogVersion)
                SELECT 'laboratorio-principal', OperationId, EnvironmentId, Mode, CatalogVersion
                FROM EnvironmentReceipts;
                """;
            migrationBuilder.Sql(ActiveProvider == "Microsoft.EntityFrameworkCore.SqlServer"
                ? "EXEC(N'" + copyReceipts.Replace("'", "''") + "');"
                : copyReceipts);

            migrationBuilder.CreateIndex(
                name: "IX_Rooms_AccessCodeDigest",
                table: "Rooms",
                column: "AccessCodeDigest",
                unique: true,
                filter: "[AccessCodeDigest] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Rooms_Kind_ExpiresAtUtc",
                table: "Rooms",
                columns: new[] { "Kind", "ExpiresAtUtc" });

        }

        protected override void Down(MigrationBuilder migrationBuilder) =>
            throw new NotSupportedException("Reverting would discard room-scoped receipts and temporary room metadata.");
    }
}
