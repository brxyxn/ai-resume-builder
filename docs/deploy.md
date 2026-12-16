# Deploy the news board

Run commands from the repository root on the reviewed commit. Start locally,
then deploy the collector and add the board privately. You can stop there
and see the actual AWS data in your browser without DNS or an OpenAI key.

| Stage | What you learn | Visible result |
|---|---|---|
| Local | Read stories from DynamoDB Local | Four sample days, no cloud access |
| Collector | Lambda writes to DynamoDB using its own IAM role | Feed health and pending articles |
| Private web | A read-only Lambda renders the board | Live headlines through a loopback preview |
| Optional editor | A Lambda uses a secret and calls OpenAI | Summaries with sources |
| Optional public site | Cloudflare → CloudFront → signed Lambda URL | https://news.xyx.dev |

The AWS steps create billable resources. Before starting, check the account's
[plan and credit expiry](https://aws.amazon.com/free/free-tier-faqs/), configure a
$1 monthly cost alert in Billing → Budgets and check the remaining
[provisioned DynamoDB allowance](https://aws.amazon.com/dynamodb/pricing/provisioned/)
across tables and indexes in us-east-1. The defaults use 10 read and 10 write units.
Reduce them if needed. S3, logs, transfer and traffic can generate charges.
Budgets send alerts and do not cap spending. OpenAI has separate billing.

## 1. Local development and CI

Use Python 3.13, uv, Node 24 or newer with pnpm 12, Docker, make, zip,
AWS CLI v2 and OpenTofu 1.11.5 or compatible. For the current development
checkout only, the local tools can be added to this shell with
`export PATH="$PWD/.tools/bin:$PWD/build/tofu:$PATH"`.

```sh
uv sync --locked --all-extras
pnpm -C web install --frozen-lockfile
eval "$(scripts/dynamo-local.sh)"
make lint
make test
uv run --locked --all-extras python scripts/preview.py
```

Open http://127.0.0.1:8080 and try the theme, sources, filters and older days.
Stop with Ctrl+C to remove the sample table. Then run `make dynamo-down` and
`unset DYNAMODB_ENDPOINT`. In containerized CI replace the Docker helper with
a ready DynamoDB Local service and `export DYNAMODB_ENDPOINT=http://dynamodb:8000`.
Without the endpoint database tests skip. Keep CHECK_LIVE_FEEDS unset for CI.

Build once per commit. The web build compiles the CSS and fingerprints the
font, illustrations, HTMX and browser code before packaging.

```sh
sh scripts/build-lambdas.sh fetcher
sh scripts/build-lambdas.sh editor
sh scripts/build-lambdas.sh web
shasum -a 256 dist/*.zip > dist/SHA256SUMS
tofu -chdir=infra init -backend=false
tofu -chdir=infra fmt -check -recursive
tofu -chdir=infra validate
tofu -chdir=infra test
```

The three test plans use a mocked provider. Run backend-free checks in a
clean checkout before configuring remote state. For an additional ZIP check
on an ARM64 host or a Docker host with ARM64 emulation, run the following.

```sh
for fn in web editor fetcher; do
  docker run --rm --network none --platform linux/arm64 \
    -v "$PWD/dist:/dist:ro" -v "$PWD/scripts/check-package.py:/check.py:ro" \
    python:3.13-slim python /check.py "$fn" || exit 1
done
```

## 2. Bootstrap AWS once

Use a temporary session for your deployment identity. If you use IAM Identity
Center, select your profile with `export AWS_PROFILE=your-profile` and sign in
with `aws sso login`. Verify the account ID and role before creating anything.
The deployer needs access to the state bucket and the resources in infra,
including IAM role creation, inline policies and PassRole for the project
roles. Never put AWS credentials in the repository.

```sh
export AWS_REGION=us-east-1
aws sts get-caller-identity
export TF_STATE_BUCKET="simplifaid-$(aws sts get-caller-identity --query Account --output text)-state-us-east-1"
```

OpenTofu stores a record of the resources it manages in S3. Create the
[bucket](https://docs.aws.amazon.com/cli/latest/reference/s3api/create-bucket.html)
once in us-east-1. If using an existing private bucket, set TF_STATE_BUCKET to
its name and verify its protections instead. Do not recreate it on each release.

```sh
aws s3api create-bucket --bucket "$TF_STATE_BUCKET" --region us-east-1
aws s3api put-public-access-block --bucket "$TF_STATE_BUCKET" \
  --public-access-block-configuration 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'
aws s3api put-bucket-versioning --bucket "$TF_STATE_BUCKET" \
  --versioning-configuration Status=Enabled
```

Keep the bucket private. The backend enables encryption and
[native locking](https://opentofu.org/docs/language/settings/backends/s3/).
Restrict access to the state object and lock file. Treat plans and state as
sensitive. Never upload them as ordinary CI artifacts.

## 3. Deploy the collector

Copy the example only the first time. Set capacity in the copy. Keep that
file for later plans. This project uses one state key and one AWS environment.
If you already have resources named simplifaid, inspect them before continuing.

```sh
cp -n infra/prod.tfvars.example infra/prod.auto.tfvars
tofu -chdir=infra init -reconfigure -backend-config="bucket=$TF_STATE_BUCKET"
shasum -a 256 -c dist/SHA256SUMS
tofu -chdir=infra plan -out=release.tfplan
```

Read the proposed changes. Expect one table, the fetcher, its execution role,
a scoped role policy and a seven-day log group. Check for unexpected deletions
or replacements. When satisfied, apply the exact saved plan.

```sh
tofu -chdir=infra apply release.tfplan
tofu -chdir=infra output functions
aws lambda invoke --function-name simplifaid-fetcher --region us-east-1 \
  --cli-read-timeout 150 --payload '{}' --cli-binary-format raw-in-base64-out \
  /tmp/simplifaid-fetcher.json
cat /tmp/simplifaid-fetcher.json
aws logs tail /aws/lambda/simplifaid-fetcher --since 10m
aws dynamodb query --table-name simplifaid --key-condition-expression 'pk = :pk' \
  --expression-attribute-values '{":pk":{"S":"PENDING"}}' --select COUNT
```

Check both the [invocation result](https://docs.aws.amazon.com/cli/latest/reference/lambda/invoke.html)
for FunctionError and the JSON for failed feeds. Inspect FEEDS in DynamoDB
Explore items. A second invocation should skip duplicate links. The collector
cannot create stories by itself. To automate collection, set
`schedule_fetcher = true` in the same variables file and repeat plan, review,
apply. This adds a Scheduler role, policy and 30-minute schedule.

## 4. Preview the AWS board without making it public

In us-east-1 use [Systems Manager → Parameter Store](https://docs.aws.amazon.com/systems-manager/latest/userguide/sysman-paramstore-su-create.html).
Create a Standard SecureString named `/simplifaid/origin_secret` under the
default aws/ssm key. Use a unique random 64-character hex value from a password
manager. Keep it for the Cloudflare step. Never use the OpenAI key here.

Set `enable_web = true` in infra/prod.auto.tfvars. Leave certificate_arn empty.
Repeat these two commands for **each** stage, reviewing each plan before apply.

```sh
tofu -chdir=infra plan -out=release.tfplan
tofu -chdir=infra apply release.tfplan
```

Now run the private preview. This invokes the real Lambda on each browser
request using your AWS profile. It needs lambda:InvokeFunction on
simplifaid-web and ssm:GetParameter with decryption on the origin parameter.
The secret stays in the local process. The preview binds only to loopback.

```sh
uv run --locked --all-extras python scripts/preview.py --aws
```

Open http://127.0.0.1:8080. Look for the collector's headlines under Just in.
The daily briefing remains empty until the editor succeeds. Ctrl+C stops the
preview and leaves AWS running. A 403 suggests an origin secret mismatch.
After rotating a cached parameter, refresh the affected Lambda deployment.

## 5. Optional manual editor run

This stage can spend money on OpenAI and remove processed entries from
PENDING. Verify access to `gpt-6-luna`, structured output and the project
budget before proceeding. Create a separate Standard SecureString named
`/simplifaid/openai_api_key` in us-east-1. Set `enable_editor = true` alongside
the existing settings and repeat plan, review and apply. Run once.

```sh
AWS_MAX_ATTEMPTS=1 aws lambda invoke --region us-east-1 \
  --function-name simplifaid-editor --cli-read-timeout 330 \
  --payload '{}' --cli-binary-format raw-in-base64-out /tmp/simplifaid-editor.json
cat /tmp/simplifaid-editor.json
```

Look for status ok, empty or failed. Inspect RUNS for tokens, DAYS for the
index and DAY#YYYY-MM-DD for stories. Refresh the preview. A successful run
removes the original pending snapshot, including items beyond the newest
250. Newer arrivals remain. Never blindly replay a timeout or partial write.

The daily editor schedule is deliberately absent. [Scheduler delivers asynchronously](https://docs.aws.amazon.com/lambda/latest/dg/with-eventbridge-scheduler.html)
and [Lambda can retry events](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html).
Add duplicate delivery protection and recovery before scheduling paid requests.

## 6. Optional public launch

DNS, the certificate and the Cloudflare rules are owner-managed for this
milestone. Keep the private stage until you control the Cloudflare zone.

1. In AWS Certificate Manager in **us-east-1**, request a public certificate
   for `news.xyx.dev` using DNS validation. Add the validation CNAME in
   Cloudflare as DNS only. Keep it for renewal. Wait for Issued.
2. Paste the ARN into `certificate_arn` in the existing variables file. Keep
   enable_web true. Review and apply the new plan. It creates an IAM-only
   Lambda function URL, CloudFront distribution and [signed origin access](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-lambda.html).
   CloudFront forwards the origin header and pagination cursor. Its own cache
   is off to enforce origin checks on every direct request.
3. In Cloudflare use Full (strict) SSL for this host. Create a
   [request header transform](https://developers.cloudflare.com/rules/transform/request-header-modification/)
   matching `http.host eq "news.xyx.dev"`. **Set static** X-Origin-Secret
   to the same value as the origin parameter, overwriting any client value.
   Do not put the value into the site, URL or browser.
4. Add a [cache rule](https://developers.cloudflare.com/cache/how-to/cache-rules/)
   for this host covering only /, /days, /story/* and /static/*. Make
   them eligible for caching, honor origin cache headers, include the query
   string in the cache key and bypass /stats and /hit. Neither private stats
   nor visitor counting ships with this milestone.
5. Run the commands below. Both direct requests should return 403. Set the
   proxied CNAME `news` to the printed CloudFront domain after the rules are
   ready. Check the public URL for 200, open a story and verify older days.

```sh
tofu -chdir=infra output -raw cloudfront_domain
curl -sS -o /dev/null -w '%{http_code}\n' "$(tofu -chdir=infra output -raw function_url)"
curl -sS -o /dev/null -w '%{http_code}\n' "https://$(tofu -chdir=infra output -raw cloudfront_domain)/"
```

## 7. Your CI/CD handoff

[CI](../.github/workflows/ci.yml) runs in a Python container on GitHub-hosted
Ubuntu for pull requests and pushes to master. It runs the local checks above,
inspects the contents and architecture of all three ZIPs and tests mocked
infrastructure plans. The live feed check is advisory. CI uses no deployment
credentials. Run the optional ARM64 smoke test separately to execute the
packaged handlers.

After a green master push, open **Actions → CI → the run → Artifacts**.
The artifact named `lambdas-<full commit SHA>` contains the three ZIPs and
SHA256SUMS for seven days. For a manual release, check out that same commit,
use a clean dist/ directory, then download and verify the artifact. Replace
RUN_ID with the numeric ID from the successful master run.

```sh
gh run download RUN_ID --name "lambdas-$(git rev-parse HEAD)" --dir dist
shasum -a 256 -c dist/SHA256SUMS
```

Linux runners can use `sha256sum` instead of shasum. Keep the deployment
settings in a protected environment and reproduce the complete variables
file for every release. Omitting a previously enabled flag can plan removal
of that stage.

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

Serialize production releases. Use the verified master ZIPs
as OpenTofu inputs and track their hashes. Review the saved plan before applying
that same plan in a protected job. Avoid a second code update outside OpenTofu.
Keep the last known good ZIPs and checksums. To roll back, pause schedules,
review the plan with those artifacts and reapply. Code rollback cannot undo
database writes. Inspect partial runs before replaying them.
