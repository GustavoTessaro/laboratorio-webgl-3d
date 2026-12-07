using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Laboratorio.Collaboration.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddModelAppearanceAndPhysics : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ModelAppearanceJson",
                table: "RoomEntities",
                type: ActiveProvider.Contains("SqlServer") ? "nvarchar(2048)" : "TEXT",
                maxLength: 2048,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PhysicsJson",
                table: "RoomEntities",
                type: ActiveProvider.Contains("SqlServer") ? "nvarchar(256)" : "TEXT",
                maxLength: 256,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            throw new System.NotSupportedException("Downgrade would discard model appearance and physics settings.");
        }
    }
}
