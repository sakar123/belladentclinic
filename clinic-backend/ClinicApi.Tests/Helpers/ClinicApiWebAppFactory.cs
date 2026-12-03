using System;
using System.Linq;
using ClinicApi.Data;
using ClinicApi.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Moq;

namespace ClinicApi.Tests.Helpers
{
    public class ClinicApiWebAppFactory : WebApplicationFactory<Program>
    {
        // Use a single, consistent database name for the lifetime of this factory instance.
        private readonly string _dbName = $"ClinicApiTestDb_{Guid.NewGuid()}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("E2E");
            builder.ConfigureServices(services =>
            {
                // Replace the pool, its lease and option registrations before adding the test provider.
                foreach (var descriptor in services.Where(d =>
                    d.ServiceType == typeof(DentalClinicContext) ||
                    d.ServiceType == typeof(DbContextOptions) ||
                    d.ServiceType.GenericTypeArguments.Contains(typeof(DentalClinicContext))).ToArray())
                {
                    services.Remove(descriptor);
                }

                services.AddDbContext<DentalClinicContext>(options => options.UseInMemoryDatabase(_dbName));
                services.RemoveAll<IFileStorageService>();
                services.AddSingleton(Mock.Of<IFileStorageService>());
            });
        }
    }
}

