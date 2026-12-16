variable "enable_web" {
  type    = bool
  default = false
}

variable "enable_editor" {
  type    = bool
  default = false
}

variable "schedule_fetcher" {
  type    = bool
  default = false
}

variable "certificate_arn" {
  description = "An issued ACM certificate for news.xyx.dev in us-east-1. Empty keeps the board private."
  type        = string
  default     = ""
  validation {
    condition     = var.certificate_arn == "" || can(regex("^arn:aws:acm:us-east-1:[0-9]{12}:certificate/.+$", var.certificate_arn))
    error_message = "Supply a us-east-1 ACM certificate ARN."
  }
}

variable "capacity" {
  type    = object({ read = number, write = number })
  default = { read = 10, write = 10 }
  validation {
    condition     = alltrue([for n in values(var.capacity) : n >= 1 && n <= 20 && floor(n) == n])
    error_message = "Select whole read and write capacities between 1 and 20."
  }
}

variable "sentry_dsn" {
  type      = string
  sensitive = true
  default   = ""
}

resource "aws_dynamodb_table" "news" {
  name           = "simplifaid"
  billing_mode   = "PROVISIONED"
  read_capacity  = var.capacity.read
  write_capacity = var.capacity.write
  hash_key       = "pk"
  range_key      = "sk"
  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "sk"
    type = "S"
  }
  ttl {
    attribute_name = "ttl"
    enabled        = true
  }
  lifecycle {
    prevent_destroy = true
  }
}

data "aws_caller_identity" "current" {}

locals {
  public = var.certificate_arn != ""
  functions = { for name, config in {
    fetcher = { enabled = true, memory = 256, timeout = 120, actions = ["Query", "PutItem"], param = "" }
    editor  = { enabled = var.enable_editor, memory = 512, timeout = 300, actions = ["Query", "GetItem", "PutItem", "UpdateItem", "BatchWriteItem"], param = "/simplifaid/openai_api_key" }
    web     = { enabled = var.enable_web || local.public, memory = 256, timeout = 10, actions = ["Query", "GetItem"], param = "/simplifaid/origin_secret" }
  } : name => config if config.enabled }
}

resource "aws_cloudwatch_log_group" "app" {
  for_each          = local.functions
  name              = "/aws/lambda/simplifaid-${each.key}"
  retention_in_days = 7
}

resource "aws_iam_role" "app" {
  for_each = local.functions
  name     = "simplifaid-${each.key}"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "lambda.amazonaws.com" } }]
  })
}

resource "aws_iam_role_policy" "app" {
  for_each = local.functions
  name     = "runtime"
  role     = aws_iam_role.app[each.key].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat([
      { Effect = "Allow", Action = [for action in each.value.actions : "dynamodb:${action}"], Resource = aws_dynamodb_table.news.arn },
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.app[each.key].arn}:*" }
      ], each.value.param == "" ? [] : [
      { Effect = "Allow", Action = ["ssm:GetParameter"], Resource = "arn:aws:ssm:us-east-1:${data.aws_caller_identity.current.account_id}:parameter${each.value.param}" }
    ])
  })
}

resource "aws_lambda_function" "app" {
  for_each         = local.functions
  function_name    = "simplifaid-${each.key}"
  role             = aws_iam_role.app[each.key].arn
  filename         = "${path.module}/../dist/${each.key}.zip"
  source_code_hash = filebase64sha256("${path.module}/../dist/${each.key}.zip")
  handler          = "news.${each.key}.handler.handler"
  runtime          = "python3.13"
  architectures    = ["arm64"]
  memory_size      = each.value.memory
  timeout          = each.value.timeout
  environment {
    variables = merge({ TABLE_NAME = aws_dynamodb_table.news.name, SENTRY_DSN = var.sentry_dsn },
    each.key == "web" ? { ORIGIN_SECRET_PARAM = each.value.param } : {})
  }
  depends_on = [aws_iam_role_policy.app]
}

output "functions" {
  value = { for name, f in aws_lambda_function.app : name => f.function_name }
}
output "table_name" {
  value = aws_dynamodb_table.news.name
}
