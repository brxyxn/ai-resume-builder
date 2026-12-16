# The editor remains manual until daily claims and recovery are implemented.
resource "aws_iam_role" "scheduler" {
  count = var.schedule_fetcher ? 1 : 0
  name  = "simplifaid-scheduler"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow", Action = "sts:AssumeRole", Principal = { Service = "scheduler.amazonaws.com" },
      Condition = { StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id } }
    }]
  })
}
resource "aws_iam_role_policy" "scheduler" {
  count = var.schedule_fetcher ? 1 : 0
  name  = "invoke-fetcher"
  role  = aws_iam_role.scheduler[0].id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "lambda:InvokeFunction", Resource = aws_lambda_function.app["fetcher"].arn }]
  })
}
resource "aws_scheduler_schedule" "fetcher" {
  count               = var.schedule_fetcher ? 1 : 0
  name                = "simplifaid-fetcher"
  schedule_expression = "rate(30 minutes)"
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = aws_lambda_function.app["fetcher"].arn
    role_arn = aws_iam_role.scheduler[0].arn
    input    = "{}"
    retry_policy {
      maximum_event_age_in_seconds = 600
      maximum_retry_attempts       = 1
    }
  }
  depends_on = [aws_iam_role_policy.scheduler]
}
