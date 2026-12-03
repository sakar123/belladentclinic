using System.Net;
using System.Net.Http.Json;
using ClinicApi.Models.DTOs.Lookup;
using ClinicApi.Tests.Fixtures;
using ClinicApi.Tests.Utilities;
using FluentAssertions;
using Xunit;

namespace ClinicApi.Tests.Integration.Lookup;

public class AppointmentStatusLookupTests : IClassFixture<ApiTestFixture>
{
    private const string LookupPath = "/api/lookup/appointment-status";
    private readonly ApiTestFixture _fx;
    public AppointmentStatusLookupTests(ApiTestFixture fx) => _fx = fx;

    [Fact]
    public async Task Crud_Flow_Works()
    {
        // Create
        var create = new CreateAppointmentStatusDto { name = $"Status-{Guid.NewGuid()}" };
        var createResp = await _fx.Client.PostAsync(LookupPath, JsonSnakeCaseSerializer.From(create));
        createResp.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await createResp.Content.ReadFromJsonAsync<AppointmentStatusDto>(JsonSnakeCaseSerializer.SerializerOptions);
        created.Should().NotBeNull();

        // GetAll
        var allResp = await _fx.Client.GetAsync(LookupPath);
        allResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // GetById
        var getResp = await _fx.Client.GetAsync($"{LookupPath}/{created!.id}");
        getResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // Update
        var updatedName = $"Updated-{Guid.NewGuid()}";
        var updateDto = new CreateAppointmentStatusDto { name = updatedName };
        var putResp = await _fx.Client.PutAsync($"{LookupPath}/{created.id}", JsonSnakeCaseSerializer.From(updateDto));
        putResp.StatusCode.Should().Be(HttpStatusCode.NoContent);

        var verify = await _fx.Client.GetFromJsonAsync<AppointmentStatusDto>($"{LookupPath}/{created.id}", JsonSnakeCaseSerializer.SerializerOptions);
        verify!.name.Should().Be(updatedName);

        // Delete
        var delResp = await _fx.Client.DeleteAsync($"{LookupPath}/{created.id}");
        delResp.StatusCode.Should().Be(HttpStatusCode.NoContent);

        var afterDel = await _fx.Client.GetAsync($"{LookupPath}/{created.id}");
        afterDel.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}

