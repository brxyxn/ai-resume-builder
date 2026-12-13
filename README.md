# Edition

A static publishing demo based on the Ghost design analysis in DESIGN.md.
Dashboard values and stories are samples. Drafts stay in the current browser's local storage.

## Local development

Run `python3 -m http.server 3000 --directory public` and visit http://localhost:3000.
There is no build, backend or dependency installation.

## Amplify Gen 3 preview

Use AWS CLI v2 with the amplifygen3 command and Node.js 24+. From this directory,
sign in with a profile permitted to deploy Amplify apps and verify the account before deploying.

```sh
aws login --profile getdesign-test --region us-east-1
export AWS_PROFILE=getdesign-test
export AWS_REGION=us-east-1
aws sts get-caller-identity
aws amplifygen3 app list
aws amplifygen3 deploy --prebuilt public --env preview
```

Check that the app name is available or already belongs to this project.
The first deployment can create AWS resources and incur charges.
Only public/ is uploaded. Use the Visit URL printed by the CLI.

## Credits

Inter and Lucide licenses are in public/assets. Images from Unsplash are named
by their photo IDs at https://images.unsplash.com/photo- followed by the filename stem.
