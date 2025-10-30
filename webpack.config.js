const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { ModuleFederationPlugin } = require('webpack').container;

module.exports = {
  entry: './src/bootstrap.ts',
  devServer: {
    static: {
      directory: path.join(__dirname, 'dist'),
    },
    port: 3001,
    hot: true,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'X-Requested-With, content-type, Authorization',
    },
  },
  output: {
    publicPath: 'auto',
    clean: true,
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx'],
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
    ],
  },
  plugins: [
    new ModuleFederationPlugin({
      name: 'tenumRenderer',
      filename: 'remoteEntry.js',
      exposes: {
        './Renderer': './src/Rendering.ts',
        './Registry': './src/Registry.ts',
      },
      shared: {
        react: {
          singleton: true,
          requiredVersion: '^18.3.1',
        },
        'react-dom': {
          singleton: true,
          requiredVersion: '^18.3.1',
        },
        '@chakra-ui/react': {
          singleton: true,
          requiredVersion: '^2.10.9',
        },
        '@emotion/react': {
          singleton: true,
          requiredVersion: '^11.14.0',
        },
        '@emotion/styled': {
          singleton: true,
          requiredVersion: '^11.14.1',
        },
        'framer-motion': {
          singleton: true,
          requiredVersion: '^12.23.16',
        },
        uuid: {
          singleton: true,
        },
        '@plantitude/sdk': {
          singleton: true,
          requiredVersion: '0.1.0',
        },
      },
    }),
    new HtmlWebpackPlugin({
      template: './public/index.html',
    }),
  ],
};

