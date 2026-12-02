using System.Threading.Tasks;
using ClinicApi.Models.DTOs;

namespace ClinicApi.Services
{
    public interface IClinicSettingsService
    {
        Task<ClinicSettingsDTO> GetAsync();
        Task<ClinicSettingsDTO> UpdateAsync(ClinicSettingsDTO settings, string? updatedBy);
    }
}

