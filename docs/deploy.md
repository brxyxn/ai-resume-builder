# First AWS deployment

**Status, December 15, 2026** — The collector and editor ZIPs build from master.
Both handlers loaded in isolated Linux ARM64 containers. No AWS resources were
created during this check. The OpenTofu configuration, public web function and
production workflows are still pending. The owner will create the CI/CD workflows.

## 1. Build and test now

CI answers “does this commit work?” It needs no AWS credentials. Use a Linux
container with Python 3.13, uv, zip and a DynamoDB Local service named
`dynamodb`. Run only trusted code on persistent self-hosted runners. Isolate
untrusted PRs from deployment machines, secrets and cloud credentials.

```sh
export DYNAMODB_ENDPOINT=http://dynamodb:8000
uv sync --locked --all-extras
make lint
make test
sh scripts/build-lambdas.sh fetcher
sh scripts/build-lambdas.sh editor
sha256sum dist/fetcher.zip dist/editor.zip > dist/SHA256SUMS
```

Wait for the service to accept connections before pytest. Without the endpoint
the database tests skip. Keep CHECK_LIVE_FEEDS unset for repeatable tests.
Save both ZIPs and their checksums as one artifact labeled with the commit SHA.
Verify with `sha256sum -c dist/SHA256SUMS` from the same directory layout
before deploying. The X64 runner builds ARM64 wheels, so import-test the ZIPs
on ARM64 or with emulation. Each ZIP fits the [Lambda direct upload limits](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html).

## 2. First AWS exercise — collect once

Start with **one function and one table** in us-east-1. Inspect the resources
in the AWS console after applying the future OpenTofu plan. This lets you
follow one invocation from Lambda to CloudWatch and DynamoDB before adding
the editor, automation or public traffic.

1. Check account plan expiry, shared usage and a $1 monthly spend alert.
   The alert cannot stop charges. [Provisioned DynamoDB](https://aws.amazon.com/dynamodb/pricing/provisioned/)
   includes 25 read and 25 write capacity units per region per payer account.
   Start with 10 of each only if available. Check storage and log ingestion too.
2. Bootstrap private, versioned S3 state with restricted access and
   [native locking](https://opentofu.org/docs/language/settings/backends/s3/).
   State and saved plans can contain secrets. Keep them out of Git, general CI
   artifacts and logs. S3 storage and requests can incur small charges.
3. Review a collector-only OpenTofu plan. Expect the Standard table
   `simplifaid` with string partition key `pk`, string sort key `sk` and
   TTL attribute `ttl`, an execution role, a seven-day log group and
   `simplifaid-fetcher`. Leave schedules disabled. Keep the function
   outside a VPC so it can reach feeds without a NAT gateway.
4. Configure Python 3.13, arm64 and `TABLE_NAME=simplifaid`. Use
   `news.fetcher.handler.handler`, 256 MB and a 120-second timeout.
   The execution role lets the running code write its log stream and use
   Query and PutItem on this table. [DynamoDB transactions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html)
   use the underlying item permissions. No OpenAI key is needed.
5. After provisioning, confirm the account with `aws sts get-caller-identity`.
   Run the following once with a role allowed to invoke this function.

```sh
aws lambda invoke --region us-east-1 --function-name simplifaid-fetcher \
  --cli-read-timeout 150 --payload '{}' --cli-binary-format raw-in-base64-out \
  /tmp/simplifaid-fetcher.json
cat /tmp/simplifaid-fetcher.json
```

Check for FunctionError and inspect the returned new and failed counts.
In DynamoDB, query pk = FEEDS for health and pk = PENDING for article rows.
Look in CloudWatch under /aws/lambda/simplifaid-fetcher for duration,
memory and throttling. Run again to check deduplication. New articles can
arrive between runs. Only then enable the 30-minute schedule.

## 3. Add the editor after the collector works

Use the same runtime and table with `news.editor.handler.handler`, 512 MB
and 300 seconds. Grant a separate role Query, GetItem, PutItem, UpdateItem
and BatchWriteItem on the table, log writes and GetParameter on the specific
SSM SecureString `/simplifaid/openai_api_key`. Check decryption access.
Enter the value directly in SSM. Keep the key out of GitHub and OpenTofu.

Test with an empty queue first. Expect an empty run and no model call.
A nonempty run can incur OpenAI charges. Confirm model access, pricing and
budget before invoking it. Inspect RUNS for status and tokens, DAYS for the
index and DAY#YYYY-MM-DD for stories. A returned failed status needs attention
even when Lambda reports a successful invocation.

**Keep the daily schedule off until duplicate delivery is handled.**
[Scheduler invokes asynchronously](https://docs.aws.amazon.com/lambda/latest/dg/with-eventbridge-scheduler.html)
and [Lambda can retry or redeliver events](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html).
The editor already retries the model once. Before scheduling, add a conditional
DynamoDB claim per Guatemala publication date, test duplicate events and
partial writes, and define recovery for an interrupted run. Check both
Scheduler delivery retries and Lambda asynchronous retries. Concurrency one
alone cannot prevent sequential duplicates. Target 06:00 America/Guatemala.

## 4. Owner-managed delivery

CD answers “which tested commit should AWS run?” Use GitHub environment
`prod`, restrict deployment branches to master and start with a manual
release. Only the trusted deploy job needs `id-token: write` and
`contents: read`. Use [GitHub OIDC for AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
for temporary credentials. The deploy role provisions resources. Lambda
execution roles run application code. Restrict PassRole to those roles.

GitHub confirmed immutable subject IDs for this repository. For the prod
environment use these exact StringEquals conditions in the role trust policy.

```json
{
  "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
  "token.actions.githubusercontent.com:sub": "repo:brxyxn@8520122/simplifaid-news@1497232640:environment:prod"
}
```

Recheck with `gh api repos/brxyxn/simplifaid-news/actions/oidc/customization/sub`
if the repository moves or its settings change. Validate the assumed identity
with STS before granting deployment work. Keep pull request jobs credential-free.

Once infra exists, serialize production releases. Use the verified master ZIPs
as OpenTofu inputs and track their hashes. Review the saved plan before applying
that same plan in a protected job. Avoid a second code update outside OpenTofu.
Keep the last known good ZIPs and checksums. To roll back, pause schedules,
review the plan with those artifacts and reapply. Code rollback cannot undo
database writes. Inspect partial runs before replaying them.

## 5. Public site later

Add web, ACM, CloudFront and Cloudflare only when the pages are ready.
Keep the function URL on AWS_IAM. Grant the CloudFront service principal
both InvokeFunctionUrl and InvokeFunction scoped to the distribution ARN
as described in [AWS origin access control](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-lambda.html).
Restrict the latter to invocation via the function URL. Keep the origin
secret check in the handler. Disable caching for /hit and /stats at both
layers and enforce Access plus JWT validation for stats. Test direct URL
and CloudFront denial, authorized stats, pagination and cache behavior.
