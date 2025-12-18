#!/bin/bash
# env.sh - Environment setup script for oss-cli

echo "Before using the oss command, please set up your environment variables:"
echo "export OSS_ACCESS_KEY_ID='your_access_key_id'"
echo "export OSS_ACCESS_KEY_SECRET='your_access_key_secret'"
echo "export OSS_ENDPOINT='your_endpoint'"
echo ""
echo "Example usage:"
echo "  oss use bucket_name         # Switch to a bucket"
echo "  oss add bucket bucket_name  # Add a new bucket"
echo "  oss upload ./ test/         # Upload current directory to bucket's test/ directory"
echo "  oss upload test.js test/    # Upload specified file to test/ directory"
echo ""
echo "For more information, use 'oss --help'"