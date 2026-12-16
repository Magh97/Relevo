using Tablero.Api.Emulation;
using Xunit;

namespace Tablero.Api.Tests;

public class EmulationGuardTests
{
    [Theory]
    [InlineData("GET", "/api/teams/t/board", true)]
    [InlineData("GET", "/api/me", true)]
    [InlineData("GET", "/api/admin/users", true)]
    [InlineData("POST", "/api/auth/logout", true)]
    [InlineData("POST", "/api/auth/LOGOUT", true)]
    [InlineData("DELETE", "/api/admin/emulations/00000000-0000-4000-8000-000000000001", true)]
    [InlineData("DELETE", "/api/admin/emulations/00000000-0000-4000-8000-000000000001/", true)]
    [InlineData("POST", "/api/admin/emulations", false)]
    [InlineData("DELETE", "/api/admin/emulations", false)]
    [InlineData("DELETE", "/api/admin/emulations/abc/extra", false)]
    [InlineData("POST", "/api/teams/t/cards", false)]
    [InlineData("PATCH", "/api/cards/c", false)]
    [InlineData("PUT", "/api/teams/t/global-categories/c", false)]
    [InlineData("DELETE", "/api/teams/t/members/u", false)]
    [InlineData("POST", "/api/auth/login", false)]
    public void IsAllowedDuringEmulation_OnlyAllowsReadsLogoutAndClosingOwnEmulation(
        string method,
        string path,
        bool expected)
    {
        Assert.Equal(expected, EmulationGuardMiddleware.IsAllowedDuringEmulation(method, path));
    }
}
