def calculate_metrics(results):
    total = len(results)

    passed = sum(1 for r in results if r.get("passed") is True)
    failed = total - passed

    # Only count requests where the agent returned a response
    # and the evaluator actually ran.
    completed = [
        r for r in results
        if "checks" in r
    ]

    api_errors = sum(1 for r in results if r.get("error"))

    total_tool_calls = sum(
        r.get("tool_calls", 0) for r in results
    )
    total_latency = sum(
        r.get("latency_ms", 0) for r in completed
    )
    total_input_tokens = sum(
        r.get("input_tokens", 0) for r in results
    )
    total_output_tokens = sum(
        r.get("output_tokens", 0) for r in results
    )

    completed_count = len(completed)

    return {
        "total_intents": total,
        "passed": passed,
        "failed": failed,
        "api_errors": api_errors,
        "completed_agent_runs": completed_count,

        "task_success_rate": round(
            (passed / total * 100) if total else 0, 2
        ),

        "average_tool_calls": round(
            total_tool_calls / completed_count
            if completed_count else 0, 2
        ),

        "average_latency_ms": round(
            total_latency / completed_count
            if completed_count else 0, 2
        ),

        "total_input_tokens": total_input_tokens,
        "total_output_tokens": total_output_tokens,
        "total_tokens": total_input_tokens + total_output_tokens,
        "total_tool_calls": total_tool_calls,
    }