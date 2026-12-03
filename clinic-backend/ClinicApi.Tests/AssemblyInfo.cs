using Xunit;

// Program.cs uses a process-wide Serilog bootstrap logger.
// Keep WebApplicationFactory hosts from reconfiguring it at the same time.
[assembly: CollectionBehavior(DisableTestParallelization = true)]
