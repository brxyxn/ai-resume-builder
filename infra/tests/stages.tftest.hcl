mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::123456789012:role/simplifaid" }
  }
  mock_resource "aws_lambda_function" {
    defaults = { arn = "arn:aws:lambda:us-east-1:123456789012:function:simplifaid-fetcher" }
  }
  mock_resource "aws_lambda_function_url" {
    defaults = { function_url = "https://example.lambda-url.us-east-1.on.aws/" }
  }
  mock_resource "aws_cloudfront_distribution" {
    defaults = { arn = "arn:aws:cloudfront::123456789012:distribution/EXAMPLE" }
  }
}
run "collector" {
  command = plan
  assert {
    condition     = length(aws_lambda_function.app) == 1 && length(aws_scheduler_schedule.fetcher) == 0 && length(aws_lambda_function_url.board) == 0
    error_message = "Default must be private, manual and collector-only."
  }
  assert {
    condition     = aws_dynamodb_table.news.billing_mode == "PROVISIONED" && aws_dynamodb_table.news.read_capacity == 10 && aws_dynamodb_table.news.write_capacity == 10
    error_message = "Check provisioned capacity."
  }
}
run "private" {
  command = plan
  variables {
    enable_web    = true
    enable_editor = true
    capacity      = { read = 3, write = 5 }
  }
  assert {
    condition     = length(aws_lambda_function.app) == 3 && length(aws_lambda_function_url.board) == 0 && aws_dynamodb_table.news.write_capacity == 5 && aws_dynamodb_table.news.read_capacity == 3
    error_message = "Private preview should have no URL and respect capacity overrides."
  }
  assert {
    condition     = alltrue([for name, f in aws_lambda_function.app : f.runtime == "python3.13" && f.architectures[0] == "arm64" && f.handler == "news.${name}.handler.handler" && length(f.vpc_config) == 0 && aws_cloudwatch_log_group.app[name].retention_in_days == 7])
    error_message = "Runtime, architecture, handler or logging mismatch."
  }
}
run "public" {
  command = plan
  variables {
    enable_web       = true
    schedule_fetcher = true
    certificate_arn  = "arn:aws:acm:us-east-1:123456789012:certificate/00000000-0000-0000-0000-000000000000"
  }
  assert {
    condition     = aws_lambda_function_url.board[0].authorization_type == "AWS_IAM" && aws_lambda_permission.invoke[0].invoked_via_function_url && aws_cloudfront_origin_access_control.board[0].signing_behavior == "always" && aws_scheduler_schedule.fetcher[0].schedule_expression == "rate(30 minutes)"
    error_message = "Check signed delivery and collection cadence."
  }
}
