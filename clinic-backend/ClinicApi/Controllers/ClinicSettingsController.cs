using System;
using System.Threading.Tasks;
using ClinicApi.Models.DTOs;
using ClinicApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClinicApi.Controllers
{
    [ApiController]
    [Route("api/clinic-settings")]
    [Authorize(Policy = "AllStaff")]
    public class ClinicSettingsController : ControllerBase
    {
        private readonly IClinicSettingsService _clinicSettingsService;

        public ClinicSettingsController(IClinicSettingsService clinicSettingsService)
        {
            _clinicSettingsService = clinicSettingsService;
        }

        [HttpGet]
        public async Task<ActionResult<ClinicSettingsDTO>> Get()
        {
            return Ok(await _clinicSettingsService.GetAsync());
        }

        [Authorize(Policy = "AdminOnly")]
        [HttpPut]
        public async Task<ActionResult<ClinicSettingsDTO>> Update(ClinicSettingsDTO settings)
        {
            try
            {
                var updatedBy = User?.Identity?.Name ?? "portal";
                return Ok(await _clinicSettingsService.UpdateAsync(settings, updatedBy));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }
    }
}

