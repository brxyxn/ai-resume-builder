resource "aws_lambda_function_url" "board" {
  count              = local.public ? 1 : 0
  function_name      = aws_lambda_function.app["web"].function_name
  authorization_type = "AWS_IAM"
}
resource "aws_cloudfront_origin_access_control" "board" {
  count                             = local.public ? 1 : 0
  name                              = "simplifaid-web"
  origin_access_control_origin_type = "lambda"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}
resource "aws_cloudfront_origin_request_policy" "board" {
  count = local.public ? 1 : 0
  name  = "simplifaid-board"
  cookies_config { cookie_behavior = "none" }
  headers_config {
    header_behavior = "whitelist"
    headers { items = ["X-Origin-Secret"] }
  }
  query_strings_config {
    query_string_behavior = "whitelist"
    query_strings { items = ["before"] }
  }
}
data "aws_cloudfront_cache_policy" "disabled" {
  count = local.public ? 1 : 0
  name  = "Managed-CachingDisabled"
}
resource "aws_cloudfront_distribution" "board" {
  count       = local.public ? 1 : 0
  enabled     = true
  aliases     = ["news.xyx.dev"]
  price_class = "PriceClass_100"
  origin {
    domain_name              = trimsuffix(trimprefix(aws_lambda_function_url.board[0].function_url, "https://"), "/")
    origin_id                = "board"
    origin_access_control_id = aws_cloudfront_origin_access_control.board[0].id
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }
  # Only Cloudflare caches responses. Every direct CloudFront request must reach the origin check.
  default_cache_behavior {
    target_origin_id         = "board"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled[0].id
    origin_request_policy_id = aws_cloudfront_origin_request_policy.board[0].id
    compress                 = true
  }
  custom_error_response {
    error_code            = 403
    error_caching_min_ttl = 0
  }
  restrictions {
    geo_restriction { restriction_type = "none" }
  }
  viewer_certificate {
    acm_certificate_arn      = var.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}
resource "aws_lambda_permission" "url" {
  count                  = local.public ? 1 : 0
  function_name          = aws_lambda_function_url.board[0].function_name
  action                 = "lambda:InvokeFunctionUrl"
  function_url_auth_type = "AWS_IAM"
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.board[0].arn
}
resource "aws_lambda_permission" "invoke" {
  count                    = local.public ? 1 : 0
  function_name            = aws_lambda_function_url.board[0].function_name
  action                   = "lambda:InvokeFunction"
  invoked_via_function_url = true
  principal                = "cloudfront.amazonaws.com"
  source_arn               = aws_cloudfront_distribution.board[0].arn
}
output "cloudfront_domain" {
  value = one(aws_cloudfront_distribution.board[*].domain_name)
}
output "function_url" {
  value = one(aws_lambda_function_url.board[*].function_url)
}
