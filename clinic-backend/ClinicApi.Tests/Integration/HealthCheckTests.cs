using System.Net;
using System.Net.Http.Json;
using System.Threading.Tasks;
using ClinicApi.Tests.Fixtures;
using FluentAssertions;
using Xunit;

namespace ClinicApi.Tests.Integration;

public class HealthCheckTests : IClassFixture<ApiTestFixture>
{
    private readonly ApiTestFixture _fixture;

    public HealthCheckTests(ApiTestFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task Get_ReturnsHealthy()
    {
        var resp = await _fixture.Client.GetAsync("/HealthCheck");
        resp.StatusCode.Should().Be(HttpStatusCode.OK);
        var value = await resp.Content.ReadFromJsonAsync<string>();
        value.Should().Be("Healthy");
    }
}

