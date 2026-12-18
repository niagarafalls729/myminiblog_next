import qs from 'qs';
import axios from 'axios';

const BASE_API_URL = `${process.env.NEXT_PUBLIC_API_KEY}`;
const joinUrl = (base, path) => {
  const normalizedBase = String(base || '').replace(/\/$/, '');
  const normalizedPath = String(path || '').replace(/^\//, '');
  return `${normalizedBase}/${normalizedPath}`;
};

export async function axiosGetMain(restUrl, payload = {}) {
  const params = new URLSearchParams(qs.stringify(payload));
  const cleaned = String(params);
  const url =
    joinUrl(BASE_API_URL, restUrl) + '?' + encodeURIComponent(cleaned);
  console.log('url', url);
  try {
    const response = await axios.get(url);
    // console.log('re', JSON.stringify(response.data));
    const inputData = response.data;

    // 그룹화된 결과를 저장할 빈 배열
    const groupedData = [];

    // 회사별로 그룹화
    const groups = {};
    for (const item of inputData) {
      if (!groups[item.company]) {
        groups[item.company] = {
          company: item.company,
          company_from_to: item.company_from_to,
          projects: [],
        };
      }

      // 프로젝트 정보 추가 (프로젝트가 null이 아닐 때만)
      if (item.project !== null) {
        groups[item.company].projects.push({
          project: item.project,
          project_from_to: item.project_from_to,
          desc: item.desc,
          stack: item.stack,
          work: item.work,
          link: item.link,
        });
      }
    }

    // 그룹화된 데이터를 배열로 변환
    for (const groupName in groups) {
      groupedData.push(groups[groupName]);
    }

    console.log(groupedData);

    return groupedData;
  } catch (error) {
    throw error;
  }
}
export async function axiosGet(restUrl, payload = {}) {
  console.log('payload', payload);
  const params = new URLSearchParams(qs.stringify(payload));
  [...params.entries()].forEach(([key, value]) => {
    if (!value) {
      params.delete(key);
    }
  });

  const cleaned = String(params);
  if (restUrl.indexOf('/') === 0) {
    restUrl = restUrl.substr(1);
  }
  const url = joinUrl(BASE_API_URL, restUrl) + '?' + params.toString();

  try {
    console.log('url', url);
    const response = await axios.get(url);
    // console.log('re', JSON.stringify(response.data));

    return response.data;
  } catch (error) {
    throw error;
  }
}
// loginToken: 로그인 토큰 (redux user.token)
//  - 넘기면 "Authorization: Bearer 토큰" 헤더를 붙인다. → 서버가 이 토큰으로 작성자를 정한다.
//  - 비회원이거나 토큰이 필요 없는 요청은 넘기지 않는다.
export async function savePost(restUrl, payload = {}, loginToken = '') {
  if (restUrl.indexOf('/') === 0) {
    restUrl = restUrl.substr(1);
  }
  const url = joinUrl(BASE_API_URL, restUrl);

  const headers = { 'Content-Type': 'application/json' };
  if (loginToken) {
    headers.Authorization = `Bearer ${loginToken}`;
  }

  try {
    const response = await axios.post(url, JSON.stringify(payload), {
      headers,
    });
    console.log('Response data:', response.data);
    return response.data;
  } catch (error) {
    console.error('API Request Error:', error);
    throw new Error('Failed to make the API request');
  }
}
export async function getPost(restUrl, payload = {}) {
  if (restUrl.indexOf('/') === 0) {
    restUrl = restUrl.substr(1);
  }
  const url = joinUrl(BASE_API_URL, restUrl);

  try {
    const response = await axios.post(url, JSON.stringify(payload), {
      headers: { 'Content-Type': 'application/json' },
    });
    // ※ 로그인 응답에는 로그인 토큰이 들어 있어서 응답 내용을 콘솔에 찍지 않는다.
    if (response.data[0] != null) {
      return response.data[0];
    }
    return response.data;
  } catch (error) {
    console.error('API Request Error:', error);
    throw new Error('Failed to make the API request');
  }
}

export async function saveBlob(restUrl, formData) {
  if (restUrl.indexOf('/') === 0) {
    restUrl = restUrl.substr(1);
  }
  const url = joinUrl(BASE_API_URL, restUrl);

  try {
    const response = await axios.post(url, formData, {
      headers: {
        'Content-Type': 'multipart/form-data', // 이미지 업로드를 위한 Content-Type
      },
    });

    console.log('Response data:', JSON.stringify(response.data));
    return response.data; // 이미지 업로드 후 서버에서 받은 데이터를 반환
  } catch (error) {
    console.error('API Request Error:', error);
    throw new Error('Failed to make the API request');
  }
}
