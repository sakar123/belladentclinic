using ClinicApi.Data;
using Microsoft.EntityFrameworkCore;

namespace ClinicApi.Tests.Utilities;

internal static class TestDatabase
{
    public static DentalClinicContext Create() =>
        new(new DbContextOptionsBuilder<DentalClinicContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
}
